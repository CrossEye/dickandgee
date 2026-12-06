// Hovering a cousin's name swaps in the version of the photo that highlights them.
const photo = document.getElementById('cousins');
const original = photo.src;
for (const link of document.querySelectorAll('a.cousin')) {
  new Image().src = link.href; // preload
  link.addEventListener('mouseenter', () => (photo.src = link.href));
  link.addEventListener('mouseleave', () => (photo.src = original));
  link.addEventListener('focus', () => (photo.src = link.href));
  link.addEventListener('blur', () => (photo.src = original));
  link.addEventListener('click', (e) => {
    e.preventDefault(); // tap on phones: toggle
    photo.src = photo.src === link.href ? original : link.href;
  });
}
