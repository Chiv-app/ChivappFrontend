/**
 * Géneros que se ofrecen en toda la app. Es una sola lista para que lo que el músico elige al registrarse
 * coincida con los filtros del buscador.
 */
export const GENRES = [
    "Mariachi",
    "Salsa",
    "Cumbia",
    "Orquesta",
    "DJ",
    "Rock",
    "Jazz",
    "Música criolla",
    "Acústico",
    "Folclore",
    "Pop",
    "Boleros",
    "Balada",
    "Huayno",
    "Reggaetón",
    "Bachata",
];

/** Los que se muestran como atajos en la portada y el buscador. */
export const POPULAR_GENRES = GENRES.slice(0, 8);
