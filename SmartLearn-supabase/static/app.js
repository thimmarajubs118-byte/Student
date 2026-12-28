document.addEventListener("submit", e => {
  const f = e.target;
  if (f.dataset.confirm && !confirm(f.dataset.confirm)) return e.preventDefault();
  const b = f.querySelector("button");
  if (b) { b.disabled = true; b.textContent = "Working..."; }
});
