// ==========================================================================
// home.js — logic for index.html (Home page) only
// ==========================================================================

document.addEventListener('DOMContentLoaded', function () {
  let position = 0;
  const track = document.getElementById('partnerTrack');
  const slideSpeed = 1; // adjust speed

  if (!track) return;

  function autoSlide() {
    position -= slideSpeed;

    if (Math.abs(position) >= track.scrollWidth / 2) {
      position = 0; // reset for seamless infinite loop
    }

    track.style.transform = `translateX(${position}px)`;
    requestAnimationFrame(autoSlide);
  }

  autoSlide();
});
