// Place tags are typed in Admin › Places, mostly in English ("Coffee",
// "Big windows"). Czech readers see the common ones in Czech; anything else
// shows exactly as typed.
const CS: Record<string, string> = {
  "coffee": "Káva", "espresso": "Espresso", "tea": "Čaj", "wine": "Víno", "beer": "Pivo", "cocktails": "Koktejly",
  "cake": "Dorty", "cakes": "Dorty", "breakfast": "Snídaně", "brunch": "Brunch", "lunch": "Obědy", "dinner": "Večeře",
  "vegan": "Veganské", "bakery": "Pekárna", "bar": "Bar", "restaurant": "Restaurace", "bookshop": "Knihkupectví",
  "big windows": "Velká okna", "high ceiling": "Vysoký strop", "high ceilings": "Vysoké stropy", "courtyard": "Dvorek",
  "garden": "Zahrádka", "terrace": "Terasa", "big space": "Velký prostor", "small space": "Malý prostor",
  "historic hall": "Historický sál", "in a gallery": "V galerii", "old prague": "Stará Praha", "quiet": "Klid",
  "busy": "Rušno", "students": "Studenti", "tourists": "Turisté", "locals": "Místní", "events": "Akce",
  "music": "Hudba", "late": "Dlouho do noci", "open late": "Otevřeno dlouho", "dog friendly": "Psi vítáni",
  "kids": "Děti vítány", "white walls": "Bílé zdi", "brick walls": "Cihlové zdi", "long wall": "Dlouhá zeď",
};

export function tagText(tag: string, locale: "cs" | "en"): string {
  if (locale !== "cs") return tag;
  return CS[tag.trim().toLowerCase()] ?? tag;
}
