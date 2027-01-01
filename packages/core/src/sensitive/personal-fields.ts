/** What the name of a field, a column or an element says about a person. */
export type PersonalField = "givenName" | "surname" | "fullName" | "address" | "birth" | "contact" | "identifier";

/** Recognises the fields of a record about a person by their names, in the languages of the web UI in Latin letters. */
export class PersonalFields {
  private static readonly NAMES: Readonly<Record<PersonalField, readonly string[]>> = {
    givenName: ["firstname", "givenname", "forename", "nome", "vorname", "prenom", "nombre"],
    surname: ["lastname", "surname", "familyname", "cognome", "nachname", "familienname", "apellido", "apellidos"],
    fullName: [
      "fullname",
      "nomecompleto",
      "nominativo",
      "nomecognome",
      "nombrecompleto",
      "customername",
      "patientname",
    ],
    address: [
      "address",
      "homeaddress",
      "streetaddress",
      "postaladdress",
      "addressline1",
      "address1",
      "street",
      "indirizzo",
      "indirizzoresidenza",
      "residenza",
      "domicilio",
      "adresse",
      "anschrift",
      "strasse",
      "direccion",
    ],
    birth: [
      "birthdate",
      "dateofbirth",
      "birthday",
      "dob",
      "datanascita",
      "datadinascita",
      "geburtsdatum",
      "fechanacimiento",
      "fechadenacimiento",
    ],
    contact: ["email", "emailaddress", "mail", "phone", "phonenumber", "mobile", "telefono", "cellulare", "telefon"],
    identifier: ["codicefiscale", "taxcode", "ssn", "iban", "passport", "passportnumber", "partitaiva"],
  };

  private static readonly BY_NAME: ReadonlyMap<string, PersonalField> = new Map(
    Object.entries(PersonalFields.NAMES).flatMap(([field, names]) =>
      names.map((name) => [name, field as PersonalField] as const),
    ),
  );

  /** The names of the examples of every manual. */
  private static readonly EXAMPLES = new Set([
    "john",
    "jane",
    "doe",
    "smith",
    "johndoe",
    "janedoe",
    "johnsmith",
    "foo",
    "bar",
    "baz",
    "test",
    "user",
    "name",
    "mario",
    "rossi",
    "mariorossi",
    "maxmustermann",
    "mustermann",
    "max",
    "juanperez",
    "alice",
    "bob",
  ]);

  /** The field a name stands for: `first_name`, `FirstName` and `first name` are the same. */
  static of(name: string): PersonalField | undefined {
    return PersonalFields.BY_NAME.get(PersonalFields.normalized(name));
  }

  /** Whether a value fits its field, and is neither the label of the field nor an example. */
  static isValue(field: PersonalField, value: string): boolean {
    const text = value.trim();
    const plain = PersonalFields.normalized(text);

    if (PersonalFields.BY_NAME.has(plain) || PersonalFields.EXAMPLES.has(plain)) {
      return false;
    }

    switch (field) {
      case "address":
        return /\p{L}{2}/u.test(text) && /\d/.test(text) && /\s/.test(text) && !/123 |example/i.test(text);
      case "birth":
        return /^(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{4})/.test(text);
      case "contact":
        return (
          /^[^\s@]{1,64}@[^\s@]{1,253}$|^\+?\d[\d ()./-]{7,18}$/.test(text) && !/@(?:.{0,200}\.)?example\b/.test(text)
        );
      case "identifier":
        return /^[A-Z0-9 ]{9,34}$/.test(text) && /\d/.test(text);
      default:
        return /^\p{Lu}[\p{L}'’. -]{1,60}$/u.test(text);
    }
  }

  private static normalized(name: string): string {
    return name
      .normalize("NFD")
      .toLowerCase()
      .replaceAll(/[^\p{L}\p{N}]/gu, "");
  }
}
