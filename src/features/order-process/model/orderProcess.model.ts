export interface OrderStep {
  number: string;
  title: string;
  desc: string;
  topBorder: string;
  badgeBg: string;
}

export const ORDER_STEPS: OrderStep[] = [
  {
    number: '01',
    title: 'Elegí tus productos',
    desc: 'Sumá al carrito las tazas, prendas o accesorios que quieras personalizar, desde 1 unidad o combinados por mayor.',
    topBorder: 'border-t-cmyk-cyan',
    badgeBg: 'bg-cmyk-cyan/15 text-ink',
  },
  {
    number: '02',
    title: 'Aprobá la muestra digital',
    desc: 'Nos mandás tu foto, logo o idea por WhatsApp y te devolvemos un montaje digital sin cargo antes de imprimir.',
    topBorder: 'border-t-cmyk-magenta',
    badgeBg: 'bg-cmyk-magenta/15 text-ink',
  },
  {
    number: '03',
    title: 'Imprimimos en 48 hs',
    desc: 'Con tu OK estampamos con tintas HD, controlamos cada pieza y coordinamos el retiro o envío a todo el país.',
    topBorder: 'border-t-cmyk-yellow',
    badgeBg: 'bg-cmyk-yellow/25 text-ink',
  },
];

export const ACCEPTED_FORMATS = [
  'PNG',
  'JPG',
  'PDF',
  'Canva',
  'Illustrator',
  'O armamos el diseño por vos',
];
