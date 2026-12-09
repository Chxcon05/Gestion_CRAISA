// Archivo aparte y no en linea: el CSP de helmet (script-src 'self') bloquea los scripts en linea de
// index.html y el modo oscuro se perdia al recargar. Lo carga el head sin defer para que corra antes de pintar.
try {
  if (localStorage.getItem('tema') === 'oscuro') document.documentElement.classList.add('dark')
} catch {}
