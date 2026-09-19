export type PartCategory =
  | "cpu"
  | "gpu"
  | "ram"
  | "storage"
  | "psu"
  | "case"
  | "cooler"
  | "motherboard";

export interface Part {
  id: string;
  name: string;
  category: PartCategory;
  price: number;
  brand: string;
}
