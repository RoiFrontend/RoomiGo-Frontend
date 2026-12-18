/**
 * Descarga un archivo generado en el navegador (PDF, Excel…) sin abrirlo en otra pestaña.
 *
 * Usa un enlace temporal con el atributo `download` y libera la URL un tiempo después:
 * revocarla justo tras el clic cancela la descarga en algunos navegadores (Firefox, Safari).
 */
export function downloadBlob(blob: Blob, fileName: string, doc: Document = document): void {
  const url = URL.createObjectURL(blob);
  const link = doc.createElement('a');
  link.href = url;
  link.download = fileName;
  link.rel = 'noopener';
  link.style.display = 'none';
  doc.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
