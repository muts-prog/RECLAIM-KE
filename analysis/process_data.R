#!/usr/bin/env Rscript
# ==========================================================================
# process_data.R
#
# This is the "brain" of the dashboard. GitHub Actions runs this script
# automatically every time a CSV lands in data-uploads/. It:
#
#   1. Reads every *.csv in data-uploads/ (each upload is kept, so the
#      surveillance record accumulates over time instead of being replaced).
#   2. Cleans and combines them into one long table of samples.
#   3. Aggregates that table into exactly the shapes the dashboard needs:
#        - monthly time series + a 12-month forecast   -> data/timeSeries.js
#        - ward-level averages (joined to coordinates) -> data/wardData.js
#        - risk-tier percentages                        -> data/riskDistribution.js
#   4. Writes those as plain JavaScript files (same format the dashboard
#      already expects), so dashboard.html/js do NOT need to change.
#
# Run locally with:   Rscript analysis/process_data.R
# (GitHub Actions runs this same command automatically — see
#  .github/workflows/process-data.yml)
# ==========================================================================

suppressWarnings(suppressMessages({
  needed <- c("dplyr", "jsonlite", "readr", "lubridate", "tidyr", "purrr")
  missing_pkgs <- needed[!sapply(needed, requireNamespace, quietly = TRUE)]
  if (length(missing_pkgs) > 0) {
    install.packages(missing_pkgs, repos = "https://cloud.r-project.org")
  }
  library(dplyr)
  library(readr)
  library(lubridate)
  library(tidyr)
  library(purrr)
}))

UPLOAD_DIR   <- "data-uploads"
COORDS_FILE  <- file.path(UPLOAD_DIR, "ward-coordinates.csv")
OUT_DIR      <- "data"
REQUIRED_COLS <- c("date", "county", "aflatoxin", "rainfall", "temperature")

message("== RECLAIM-KE data pipeline ==")

# --------------------------------------------------------------------------
# 1. Read + combine every uploaded CSV (skip the coordinates lookup file
#    and anything that isn't a real data upload).
# --------------------------------------------------------------------------
csv_files <- list.files(UPLOAD_DIR, pattern = "\\.csv$", full.names = TRUE)
csv_files <- csv_files[basename(csv_files) != basename(COORDS_FILE)]

if (length(csv_files) == 0) {
  stop("No CSV files found in data-uploads/. Upload a dataset from the Data Management page first.")
}

message(sprintf("Found %d upload(s): %s", length(csv_files), paste(basename(csv_files), collapse = ", ")))

read_one <- function(path) {
  df <- suppressMessages(read_csv(path, show_col_types = FALSE))
  names(df) <- tolower(trimws(names(df)))

  missing <- setdiff(REQUIRED_COLS, names(df))
  if (length(missing) > 0) {
    warning(sprintf("Skipping %s — missing required column(s): %s",
                     basename(path), paste(missing, collapse = ", ")))
    return(NULL)
  }

  df %>%
    transmute(
      source_file = basename(path),
      date        = as_date(date),
      ward        = as.character(county),
      aflatoxin   = as.numeric(aflatoxin),
      rainfall    = as.numeric(rainfall),
      temperature = as.numeric(temperature)
    ) %>%
    filter(!is.na(date), !is.na(aflatoxin))
}

samples <- map(csv_files, read_one) %>% compact() %>% bind_rows()

if (nrow(samples) == 0) {
  stop("None of the uploaded CSVs contained valid rows. Check the column names/format.")
}

# NOTE: we intentionally do NOT de-duplicate rows here. Two genuinely
# different samples from the same ward can legitimately share the same
# reading (e.g. "3.28 ppb" appearing twice), so content-based dedup would
# silently under-count real data. If you accidentally upload the same file
# twice, just delete the extra copy from data-uploads/.

message(sprintf("Combined dataset: %d samples across %d wards, %s to %s",
                 nrow(samples), n_distinct(samples$ward),
                 format(min(samples$date)), format(max(samples$date))))

# --------------------------------------------------------------------------
# 2. Monthly time series + a simple 12-month EWM/seasonal forecast
# --------------------------------------------------------------------------
monthly <- samples %>%
  mutate(year = year(date), month = month(date)) %>%
  group_by(year, month) %>%
  summarise(aflatoxin = mean(aflatoxin, na.rm = TRUE), count = n(), .groups = "drop") %>%
  arrange(year, month) %>%
  mutate(label = paste(month.abb[month], year))

# Exponentially weighted mean (alpha = 0.3), used as the forecast anchor
alpha <- 0.3
ewm <- monthly$aflatoxin[1]
for (i in seq_along(monthly$aflatoxin)) ewm <- alpha * monthly$aflatoxin[i] + (1 - alpha) * ewm

# Seasonal index per calendar month = (that month's historical mean) / (overall mean)
seasonal_index <- monthly %>%
  group_by(month) %>%
  summarise(seasonal_mean = mean(aflatoxin), .groups = "drop") %>%
  mutate(index = seasonal_mean / mean(monthly$aflatoxin))

last_date <- max(samples$date)
forecast_months <- seq(floor_date(last_date, "month") %m+% months(1), by = "month", length.out = 12)

forecast <- tibble(date = forecast_months) %>%
  mutate(
    year  = year(date),
    month = month(date),
    label = paste(month.abb[month], year)
  ) %>%
  left_join(seasonal_index %>% select(month, index), by = "month") %>%
  mutate(index = ifelse(is.na(index), 1, index),
         aflatoxin = round(ewm * index, 2))

# --------------------------------------------------------------------------
# 3. Ward-level averages, joined to lat/lon lookup
# --------------------------------------------------------------------------
coords <- suppressMessages(read_csv(COORDS_FILE, show_col_types = FALSE))
names(coords) <- tolower(trimws(names(coords)))

ward_summary <- samples %>%
  group_by(ward) %>%
  summarise(aflatoxin = mean(aflatoxin, na.rm = TRUE), n = n(), .groups = "drop") %>%
  left_join(coords, by = "ward") %>%
  arrange(desc(aflatoxin))

unmatched <- ward_summary %>% filter(is.na(lat) | is.na(lon))
if (nrow(unmatched) > 0) {
  message(sprintf(
    "NOTE: %d ward(s) have no coordinates yet and will be skipped on the map: %s\n      Add them to %s to include them.",
    nrow(unmatched), paste(unmatched$ward, collapse = ", "), COORDS_FILE
  ))
  write_csv(unmatched %>% select(ward), file.path(UPLOAD_DIR, "unmatched_wards.csv"))
}

ward_summary_mapped <- ward_summary %>% filter(!is.na(lat), !is.na(lon))

# --------------------------------------------------------------------------
# 4. Risk-tier distribution (Kenya's 10 ppb safety threshold)
# --------------------------------------------------------------------------
risk <- samples %>%
  mutate(tier = case_when(
    aflatoxin <= 10  ~ "safe",
    aflatoxin <= 50  ~ "moderate",
    aflatoxin <= 150 ~ "high",
    TRUE             ~ "critical"
  )) %>%
  count(tier) %>%
  mutate(pct = round(100 * n / sum(n), 1))

risk_pct <- setNames(as.list(risk$pct), risk$tier)
for (t in c("safe", "moderate", "high", "critical")) if (is.null(risk_pct[[t]])) risk_pct[[t]] <- 0

# --------------------------------------------------------------------------
# 5. Write out data/*.js — same variable names dashboard.js already expects
# --------------------------------------------------------------------------
dir.create(OUT_DIR, showWarnings = FALSE)

to_js_array <- function(df, fields) {
  rows <- pmap_chr(df[fields], function(...) {
    vals <- list(...)
    parts <- imap_chr(vals, function(v, name) {
      if (is.character(v)) sprintf('"%s":"%s"', name, gsub('"', '\\\\"', v))
      else sprintf('"%s":%s', name, v)
    })
    paste0("{", paste(parts, collapse = ","), "}")
  })
  paste0("[\n    ", paste(rows, collapse = ",\n    "), "\n]")
}

# -- timeSeries.js --
real_js <- monthly %>%
  transmute(label, year, month, aflatoxin = round(aflatoxin, 2), count) %>%
  to_js_array(c("label", "year", "month", "aflatoxin", "count"))

pred_js <- forecast %>%
  transmute(label, year, month, aflatoxin) %>%
  to_js_array(c("label", "year", "month", "aflatoxin"))

writeLines(c(
  "// AUTO-GENERATED by analysis/process_data.R — do not edit by hand.",
  "// Source: every CSV in data-uploads/. Re-runs automatically on each upload.",
  paste0("const realTimeSeries = ", real_js, ";"),
  "",
  paste0("const predTimeSeries = ", pred_js, ";")
), file.path(OUT_DIR, "timeSeries.js"))

# -- wardData.js --
ward_js <- ward_summary_mapped %>%
  transmute(ward, aflatoxin = round(aflatoxin, 2), n, lat, lon) %>%
  to_js_array(c("ward", "aflatoxin", "n", "lat", "lon"))

writeLines(c(
  "// AUTO-GENERATED by analysis/process_data.R — do not edit by hand.",
  "// Source: every CSV in data-uploads/, joined to data-uploads/ward-coordinates.csv",
  paste0("const realWardData = ", ward_js, ";")
), file.path(OUT_DIR, "wardData.js"))

# -- riskDistribution.js --
writeLines(c(
  "// AUTO-GENERATED by analysis/process_data.R — do not edit by hand.",
  sprintf(
    "const riskDistribution = { safe: %s, moderate: %s, high: %s, critical: %s, total: %s };",
    risk_pct$safe, risk_pct$moderate, risk_pct$high, risk_pct$critical, nrow(samples)
  )
), file.path(OUT_DIR, "riskDistribution.js"))

message("Wrote data/timeSeries.js, data/wardData.js, data/riskDistribution.js")
message("== Done ==")
