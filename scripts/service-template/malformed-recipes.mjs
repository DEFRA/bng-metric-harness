/**
 * The recipe for the corpus's file that is not a GeoPackage at all: a text
 * file with a `.gpkg` extension, written from the text given. Kept apart from
 * recipes.mjs, which lists it with the rest.
 */

export const KIND_WRITTEN = "written";

/** The malformed fixtures. */
export function malformedRecipes() {
  return [
    {
      path: "malformed/not-a-geopackage.gpkg",
      kind: KIND_WRITTEN,
      covers: "A text file with a `.gpkg` extension: not a GeoPackage at all",
      expected: "refused: the file cannot be read as a GeoPackage",
      text: "This is not a geopackage!\n",
    },
  ];
}
