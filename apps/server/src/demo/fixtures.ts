import type { Listing } from '@car-hunt/shared';

type DemoEntry = Omit<Listing, 'sourceUrl' | 'domain'>;

export const DEMO_LISTINGS: DemoEntry[] = [
  {
    title: 'Audi RS3 Sportback 2.5 TFSI quattro S tronic',
    price: 54900, mileage: 48000, year: 2020, power: 400,
    fuel: 'gasoline', gearbox: 'automatic',
    brand: 'Audi', model: 'RS3', version: 'Sportback quattro',
    color: 'Gris Nardo', displacement: 2480, doors: 5, seats: 5,
    owners: 1, co2: 199, consumption: 8.8,
    location: 'Lyon, Rhône', sellerType: 'dealer',
    imageUrl: 'https://images.unsplash.com/photo-1606664515524-ed2f786a0bd6?w=1200',
    images: [
      'https://images.unsplash.com/photo-1606664515524-ed2f786a0bd6?w=1200',
      'https://images.unsplash.com/photo-1552519507-da3b142c6e3d?w=1200',
      'https://images.unsplash.com/photo-1542362567-b07e54358753?w=1200',
    ],
    manual: false, extractionMethod: 'demo',
  },
  {
    title: 'Peugeot 308 SW 1.5 BlueHDi 130 Allure',
    price: 15900, mileage: 92000, year: 2019, power: 130,
    fuel: 'diesel', gearbox: 'manual',
    brand: 'Peugeot', model: '308', version: 'SW Allure',
    color: 'Gris Artense', displacement: 1499, doors: 5, seats: 5,
    owners: 2, co2: 108, consumption: 4.1,
    location: 'Nantes, Loire-Atlantique', sellerType: 'dealer',
    imageUrl: 'https://images.unsplash.com/photo-1541899481282-d53bffe3c35d?w=1200',
    images: [
      'https://images.unsplash.com/photo-1541899481282-d53bffe3c35d?w=1200',
      'https://images.unsplash.com/photo-1494976388531-d1058494cdd8?w=1200',
    ],
    manual: false, extractionMethod: 'demo',
  },
  {
    title: 'BMW Série 3 330e Touring M Sport',
    price: 38500, mileage: 62000, year: 2021, power: 292,
    fuel: 'hybrid', gearbox: 'automatic',
    brand: 'BMW', model: 'Série 3', version: '330e Touring M Sport',
    color: 'Blanc Alpin', displacement: 1998, doors: 5, seats: 5,
    owners: 1, co2: 42, consumption: 1.9,
    location: 'Paris', sellerType: 'dealer',
    imageUrl: 'https://images.unsplash.com/photo-1555215695-3004980ad54e?w=1200',
    images: [
      'https://images.unsplash.com/photo-1555215695-3004980ad54e?w=1200',
      'https://images.unsplash.com/photo-1580273916550-e323be2ae537?w=1200',
    ],
    manual: false, extractionMethod: 'demo',
  },
  {
    title: 'Renault Clio 1.0 TCe 90 Intens',
    price: 12900, mileage: 45000, year: 2020, power: 90,
    fuel: 'gasoline', gearbox: 'manual',
    brand: 'Renault', model: 'Clio', version: 'V Intens',
    color: 'Rouge Flamme', displacement: 999, doors: 5, seats: 5,
    owners: 1, co2: 117, consumption: 5.1,
    location: 'Toulouse, Haute-Garonne', sellerType: 'private',
    imageUrl: 'https://images.unsplash.com/photo-1517524206127-48bbd363f3d7?w=1200',
    images: ['https://images.unsplash.com/photo-1517524206127-48bbd363f3d7?w=1200'],
    manual: false, extractionMethod: 'demo',
  },
  {
    title: 'Porsche 911 Carrera S Coupé PDK',
    price: 94500, mileage: 35000, year: 2020, power: 450,
    fuel: 'gasoline', gearbox: 'automatic',
    brand: 'Porsche', model: '911', version: '992 Carrera S',
    color: 'Gris GT', displacement: 2981, doors: 2, seats: 4,
    owners: 1, co2: 206, consumption: 8.9,
    location: 'Monaco', sellerType: 'dealer',
    imageUrl: 'https://images.unsplash.com/photo-1503376780353-7e6692767b70?w=1200',
    images: [
      'https://images.unsplash.com/photo-1503376780353-7e6692767b70?w=1200',
      'https://images.unsplash.com/photo-1614200179396-2bdb77ebf81b?w=1200',
      'https://images.unsplash.com/photo-1611566026373-c7c4ef404fcc?w=1200',
    ],
    manual: false, extractionMethod: 'demo',
  },
  {
    title: 'Dacia Duster 1.5 Blue dCi 115 4x4 Prestige',
    price: 18900, mileage: 68000, year: 2020, power: 115,
    fuel: 'diesel', gearbox: 'manual',
    brand: 'Dacia', model: 'Duster', version: 'II Prestige 4x4',
    color: 'Gris Comète', displacement: 1461, doors: 5, seats: 5,
    owners: 1, co2: 139, consumption: 5.3,
    location: 'Grenoble, Isère', sellerType: 'dealer',
    imageUrl: 'https://images.unsplash.com/photo-1581540222194-0def2dda95b8?w=1200',
    images: ['https://images.unsplash.com/photo-1581540222194-0def2dda95b8?w=1200'],
    manual: false, extractionMethod: 'demo',
  },
];

export function getDemoListing(url: string): DemoEntry {
  let hash = 0;
  for (let i = 0; i < url.length; i++) hash = (hash * 31 + url.charCodeAt(i)) | 0;
  const idx = Math.abs(hash) % DEMO_LISTINGS.length;
  return DEMO_LISTINGS[idx]!;
}
