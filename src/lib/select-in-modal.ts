import type { SelectProps } from "@heroui/react";

/**
 * Para un <Select> dentro de un <Modal>: sin esto el modal marca su lista con aria-hidden
 * y los lectores de pantalla no leen las opciones.
 */
export const SELECT_IN_MODAL = { "data-react-aria-top-layer": "true" } as SelectProps["popoverProps"];
