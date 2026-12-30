/**
 * Opción destructiva de un menú (bloquear, eliminar, cancelar). Va sin `color="danger"`: ese color pinta el fondo de rojo
 * al pasar el mouse o llegar con el teclado, y el texto rojo encima no se lee.
 */
export const DANGER_MENU_ITEM = [
  "text-danger-text",
  "data-[hover=true]:bg-danger/10 data-[hover=true]:text-danger-text",
  "data-[selectable=true]:focus:bg-danger/10 data-[selectable=true]:focus:text-danger-text",
].join(" ");
