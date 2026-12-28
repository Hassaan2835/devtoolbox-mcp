/**
 * Fake data generator: realistic-looking people, companies and lorem
 * ipsum for tests, demos and seed data. Everything is invented
 * locally from built-in word lists — no network, no real personal
 * data. Emails use the reserved example.com/example.org/example.net
 * domains and phone numbers use the fictional 555-0100–555-0199
 * range, so generated records can never reach a real person.
 *
 * Pass a numeric `seed` to get the same output every time (handy for
 * reproducible tests and snapshots); without one, each call is
 * seeded from the operating system's random source.
 */

import { randomInt, randomUUID } from "node:crypto";

export class FakeDataError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FakeDataError";
  }
}

/** mulberry32: small, fast, deterministic 32-bit PRNG. */
function makeRandom(seed?: number): () => number {
  let state = (seed === undefined ? randomInt(0, 0x100000000) : seed) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Random = () => number;

function pick<T>(random: Random, items: readonly T[]): T {
  return items[Math.floor(random() * items.length)] as T;
}

function intBetween(random: Random, min: number, max: number): number {
  return min + Math.floor(random() * (max - min + 1));
}

function checkCount(count: number, max: number): void {
  if (!Number.isInteger(count) || count < 1 || count > max) {
    throw new FakeDataError(`Count must be a whole number between 1 and ${max}.`);
  }
}

function checkSeed(seed?: number): void {
  if (seed !== undefined && !Number.isInteger(seed)) {
    throw new FakeDataError("Seed must be a whole number.");
  }
}

const FIRST_NAMES = [
  "Aisha", "Alan", "Alex", "Amara", "Andrew", "Anna", "Arjun", "Ava",
  "Ben", "Bianca", "Carlos", "Chen", "Clara", "David", "Diana", "Elena",
  "Elias", "Emma", "Ethan", "Fatima", "Felix", "Fiona", "George", "Grace",
  "Hana", "Hassan", "Hugo", "Ines", "Ivan", "Jane", "Jonas", "Julia",
  "Karan", "Kate", "Lars", "Laura", "Liam", "Lina", "Lucas", "Maria",
  "Mateo", "Maya", "Mehmet", "Mia", "Nadia", "Noah", "Nora", "Omar",
  "Oscar", "Paula", "Peter", "Priya", "Ravi", "Rosa", "Sam", "Sara",
  "Sofia", "Tariq", "Tomas", "Uma", "Victor", "Wendy", "Yuki", "Zainab",
] as const;

const LAST_NAMES = [
  "Ahmed", "Ali", "Anderson", "Brown", "Chen", "Costa", "Davies", "Dubois",
  "Evans", "Fernandez", "Fischer", "Garcia", "Gomez", "Haddad", "Hansen",
  "Hassan", "Hernandez", "Ibrahim", "Ivanov", "Johnson", "Kaur", "Khan",
  "Kim", "Kowalski", "Kumar", "Larsen", "Lee", "Lopez", "Martin", "Martinez",
  "Meyer", "Miller", "Mohammed", "Moore", "Muller", "Nakamura", "Novak",
  "O'Brien", "Okafor", "Olsen", "Park", "Patel", "Petrov", "Popov", "Rahman",
  "Rossi", "Santos", "Schmidt", "Sharma", "Silva", "Singh", "Smith", "Suzuki",
  "Tanaka", "Taylor", "Thomas", "Walker", "Wang", "Weber", "Williams",
  "Wilson", "Yamada", "Zhang",
] as const;

const JOB_TITLES = [
  "Software Engineer", "Product Manager", "Data Analyst", "UX Designer",
  "DevOps Engineer", "QA Engineer", "Project Manager", "Support Specialist",
  "Marketing Manager", "Accountant", "HR Coordinator", "Sales Representative",
  "Systems Administrator", "Technical Writer", "Business Analyst",
  "Operations Manager", "Customer Success Manager", "Frontend Developer",
  "Backend Developer", "Mobile Developer",
] as const;

const STREET_NAMES = [
  "Maple", "Oak", "Cedar", "Pine", "Elm", "Willow", "Birch", "River",
  "Hill", "Park", "Lake", "Sunset", "Meadow", "Forest", "Harbor", "Valley",
] as const;

const STREET_TYPES = ["Street", "Avenue", "Road", "Lane", "Drive", "Court"] as const;

const CITIES = [
  { city: "Springfield", state: "Illinois", country: "United States" },
  { city: "Riverton", state: "Wyoming", country: "United States" },
  { city: "Fairview", state: "Oregon", country: "United States" },
  { city: "Greenville", state: "South Carolina", country: "United States" },
  { city: "Madison", state: "Wisconsin", country: "United States" },
  { city: "Salem", state: "Oregon", country: "United States" },
  { city: "Clinton", state: "Iowa", country: "United States" },
  { city: "Georgetown", state: "Texas", country: "United States" },
  { city: "Arlington", state: "Virginia", country: "United States" },
  { city: "Franklin", state: "Tennessee", country: "United States" },
] as const;

const COMPANY_WORDS = [
  "Northwind", "Bluepeak", "Silverline", "Quantum", "Brightpath", "Evergreen",
  "Redwood", "Starlight", "Ironbridge", "Cloudhaven", "Pixelforge",
  "Datawise", "Greenfield", "Highpoint", "Lakeside", "Moonstone",
  "Oceanview", "Pinnacle", "Riverstone", "Skyline", "Summit", "TrueNorth",
  "Vector", "Westbrook", "Zenith",
] as const;

const COMPANY_SUFFIXES = [
  "Labs", "Technologies", "Systems", "Solutions", "Group", "Studio",
  "Networks", "Software", "Digital", "Industries",
] as const;

const INDUSTRIES = [
  "Software", "Healthcare", "Finance", "Education", "Retail", "Logistics",
  "Manufacturing", "Media", "Energy", "Hospitality", "Real Estate",
  "Agriculture",
] as const;

const CATCHPHRASE_PARTS = {
  verbs: ["Build", "Ship", "Scale", "Simplify", "Automate", "Connect", "Empower", "Transform"],
  objects: ["better products", "smarter workflows", "happier teams", "faster delivery", "reliable systems", "modern experiences"],
  endings: ["without the busywork", "at any scale", "in days, not months", "with confidence", "for everyone"],
} as const;

const EMAIL_DOMAINS = ["example.com", "example.org", "example.net"] as const;

export interface FakeAddress {
  street: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
}

export interface FakePerson {
  id: string;
  firstName: string;
  lastName: string;
  fullName: string;
  username: string;
  email: string;
  phone: string;
  dateOfBirth: string;
  age: number;
  jobTitle: string;
  company: string;
  address: FakeAddress;
  website: string;
}

export interface FakeCompany {
  id: string;
  name: string;
  industry: string;
  catchphrase: string;
  email: string;
  phone: string;
  employeeCount: number;
  foundedYear: number;
  address: FakeAddress;
  website: string;
}

function fakeAddress(random: Random): FakeAddress {
  const place = pick(random, CITIES);
  return {
    street: `${intBetween(random, 1, 9999)} ${pick(random, STREET_NAMES)} ${pick(random, STREET_TYPES)}`,
    city: place.city,
    state: place.state,
    postalCode: String(intBetween(random, 10000, 99999)),
    country: place.country,
  };
}

/** Fictional NANP number: area code + 555-01xx (reserved for fiction). */
function fakePhone(random: Random): string {
  const area = intBetween(random, 202, 989);
  const line = String(intBetween(random, 100, 199)).padStart(4, "0");
  return `+1 (${area}) 555-${line}`;
}

function companyName(random: Random): string {
  return `${pick(random, COMPANY_WORDS)} ${pick(random, COMPANY_SUFFIXES)}`;
}

function slug(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

/**
 * Deterministic UUID-shaped id derived from the PRNG, so a seeded run
 * is fully reproducible. Unseeded runs use a real random UUID.
 */
function fakeId(random: Random, seeded: boolean): string {
  if (!seeded) return randomUUID();
  const hex = (length: number) =>
    Array.from({ length }, () => "0123456789abcdef"[Math.floor(random() * 16)]).join("");
  const variant = "89ab"[Math.floor(random() * 4)];
  return `${hex(8)}-${hex(4)}-4${hex(3)}-${variant}${hex(3)}-${hex(12)}`;
}

export interface FakePersonOptions {
  count?: number;
  seed?: number;
}

export function generateFakePeople(options: FakePersonOptions = {}): FakePerson[] {
  const count = options.count ?? 1;
  checkCount(count, 50);
  checkSeed(options.seed);
  const random = makeRandom(options.seed);
  const seeded = options.seed !== undefined;
  const people: FakePerson[] = [];

  for (let i = 0; i < count; i++) {
    const firstName = pick(random, FIRST_NAMES);
    const lastName = pick(random, LAST_NAMES);
    const username = `${slug(firstName)}.${slug(lastName)}${intBetween(random, 1, 99)}`;
    const age = intBetween(random, 18, 80);
    const birthYear = new Date().getUTCFullYear() - age;
    const birthMonth = intBetween(random, 1, 12);
    const birthDay = intBetween(random, 1, 28);
    const company = companyName(random);
    people.push({
      id: fakeId(random, seeded),
      firstName,
      lastName,
      fullName: `${firstName} ${lastName}`,
      username,
      email: `${username}@${pick(random, EMAIL_DOMAINS)}`,
      phone: fakePhone(random),
      dateOfBirth: `${birthYear}-${String(birthMonth).padStart(2, "0")}-${String(birthDay).padStart(2, "0")}`,
      age,
      jobTitle: pick(random, JOB_TITLES),
      company,
      address: fakeAddress(random),
      website: `https://${slug(company)}.example.com`,
    });
  }
  return people;
}

export interface FakeCompanyOptions {
  count?: number;
  seed?: number;
}

export function generateFakeCompanies(options: FakeCompanyOptions = {}): FakeCompany[] {
  const count = options.count ?? 1;
  checkCount(count, 50);
  checkSeed(options.seed);
  const random = makeRandom(options.seed);
  const seeded = options.seed !== undefined;
  const companies: FakeCompany[] = [];

  for (let i = 0; i < count; i++) {
    const name = companyName(random);
    companies.push({
      id: fakeId(random, seeded),
      name,
      industry: pick(random, INDUSTRIES),
      catchphrase: `${pick(random, CATCHPHRASE_PARTS.verbs)} ${pick(random, CATCHPHRASE_PARTS.objects)} ${pick(random, CATCHPHRASE_PARTS.endings)}.`,
      email: `hello@${slug(name)}.example.com`,
      phone: fakePhone(random),
      employeeCount: intBetween(random, 2, 5000),
      foundedYear: intBetween(random, 1980, new Date().getUTCFullYear()),
      address: fakeAddress(random),
      website: `https://${slug(name)}.example.com`,
    });
  }
  return companies;
}

const LOREM_WORDS = [
  "lorem", "ipsum", "dolor", "sit", "amet", "consectetur", "adipiscing",
  "elit", "sed", "do", "eiusmod", "tempor", "incididunt", "ut", "labore",
  "et", "dolore", "magna", "aliqua", "enim", "ad", "minim", "veniam",
  "quis", "nostrud", "exercitation", "ullamco", "laboris", "nisi",
  "aliquip", "ex", "ea", "commodo", "consequat", "duis", "aute", "irure",
  "in", "reprehenderit", "voluptate", "velit", "esse", "cillum", "fugiat",
  "nulla", "pariatur", "excepteur", "sint", "occaecat", "cupidatat",
  "non", "proident", "sunt", "culpa", "qui", "officia", "deserunt",
  "mollit", "anim", "id", "est", "laborum", "perspiciatis", "unde",
  "omnis", "iste", "natus", "error", "voluptatem", "accusantium",
  "doloremque", "laudantium", "totam", "rem", "aperiam", "eaque",
  "ipsa", "quae", "ab", "illo", "inventore", "veritatis", "quasi",
  "architecto", "beatae", "vitae", "dicta", "explicabo", "nemo",
  "ipsam", "quia", "aspernatur", "aut", "odit", "fugit",
] as const;

function loremSentence(random: Random, classicStart: boolean): string {
  const words: string[] = classicStart
    ? ["Lorem", "ipsum", "dolor", "sit", "amet"]
    : [];
  const target = intBetween(random, 6, 14);
  while (words.length < target) {
    words.push(pick(random, LOREM_WORDS));
  }
  const sentence = words.join(" ");
  return `${sentence.charAt(0).toUpperCase()}${sentence.slice(1)}.`;
}

export interface LoremOptions {
  paragraphs?: number;
  sentencesPerParagraph?: number;
  seed?: number;
}

export function generateLorem(options: LoremOptions = {}): string {
  const paragraphs = options.paragraphs ?? 3;
  const sentences = options.sentencesPerParagraph ?? 5;
  if (!Number.isInteger(paragraphs) || paragraphs < 1 || paragraphs > 50) {
    throw new FakeDataError("Paragraphs must be a whole number between 1 and 50.");
  }
  if (!Number.isInteger(sentences) || sentences < 1 || sentences > 20) {
    throw new FakeDataError("Sentences per paragraph must be a whole number between 1 and 20.");
  }
  checkSeed(options.seed);
  const random = makeRandom(options.seed);

  const blocks: string[] = [];
  for (let p = 0; p < paragraphs; p++) {
    const parts: string[] = [];
    for (let s = 0; s < sentences; s++) {
      parts.push(loremSentence(random, p === 0 && s === 0));
    }
    blocks.push(parts.join(" "));
  }
  return blocks.join("\n\n");
}

export function formatFakePeople(people: FakePerson[], seed?: number): string {
  const header =
    `Generated ${people.length} fake ${people.length === 1 ? "person" : "people"}` +
    (seed !== undefined ? ` (seed ${seed}, reproducible)` : "") +
    ". All records are invented; emails use example.* domains and phones use the fictional 555-01xx range.";
  return `${header}\n\n${JSON.stringify(people, null, 2)}`;
}

export function formatFakeCompanies(companies: FakeCompany[], seed?: number): string {
  const header =
    `Generated ${companies.length} fake ${companies.length === 1 ? "company" : "companies"}` +
    (seed !== undefined ? ` (seed ${seed}, reproducible)` : "") +
    ". All records are invented; emails and websites use example.com.";
  return `${header}\n\n${JSON.stringify(companies, null, 2)}`;
}
