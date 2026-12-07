/* ==========================================================================
   1. BOTÓN FLOTANTE DEL MANUAL DE USUARIO
   --------------------------------------------------------------------------
   La tercera entrega pide que el manual sea accesible con un enlace o botón
   siempre visible. Se dibuja una sola vez en App, así aparece tanto en el
   sitio público como en los tableros internos.
   ========================================================================== */
import { IconBook } from '@tabler/icons-react';
import './manualLink.css';

// El manual vive en public/docs: Vite lo sirve en la raíz del sitio.
const MANUAL_URL = '/docs/manual-de-usuario.html';

function ManualLink() {
  return (
    <a
      className="pedestalManualLink"
      href={MANUAL_URL}
      target="_blank"
      rel="noreferrer noopener"
      title="Abrir el manual de usuario"
      aria-label="Abrir el manual de usuario"
    >
      <IconBook size={18} stroke={1.8} />
      <span>Manual de usuario</span>
    </a>
  );
}

export default ManualLink;
