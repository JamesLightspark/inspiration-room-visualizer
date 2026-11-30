export type Product = {
  id: string;
  name: string;
  url: string;
  image: string;
  price: number;
  wasPrice?: number;
  sku?: string;
  brand?: string;
  /** Leaf category from the store breadcrumb, e.g. "Sofas" */
  category: string;
  /** Top-level department, e.g. "Living" */
  room: string;
  /** Inches */
  dims?: { w?: number; h?: number; d?: number };
};

export type Catalog = {
  source: string;
  generatedAt: string;
  note?: string;
  products: Product[];
};

/** A product instance placed in a room photo. Positions are fractions of the photo (0–1). */
export type Placed = {
  uid: string;
  productId: string;
  /** centre x, 0–1 of photo width */
  x: number;
  /** centre y, 0–1 of photo height */
  y: number;
  /** width as a fraction of photo width */
  w: number;
  /** degrees */
  rot: number;
  flip: boolean;
  /** vertical scale 0.3–1 — fakes floor perspective for rugs and tables */
  squash: number;
  /** remove white studio background */
  cutout: boolean;
  /** drop shadow under the piece */
  shadow: boolean;
  /** stacking order; follows depth (y) automatically until the user sets it by hand */
  z: number;
  zLock?: boolean;
};

export type Recommendation = {
  id: string;
  reason: string;
  x: number;
  y: number;
  width: number;
};

export type Analysis = {
  roomType: string;
  style: string;
  palette: string[];
  lighting: string;
  summary: string;
  recommendations: Recommendation[];
};

export type Room = {
  id: string;
  name: string;
  /** downscaled JPEG data URL of the homeowner's photo */
  src: string;
  natW: number;
  natH: number;
  items: Placed[];
  analysis?: Analysis;
  /** data URL of the latest photoreal render */
  render?: string;
};
