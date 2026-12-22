/* Visual metadata for the app's Medical Categories cards.
 * Palette + icons mirror the Flutter ModernCategoryCard / categories_data.dart. */

export const CATEGORY_VISUALS = {
  cardiovascular: {
    icon: "heartPulse",
    main: "#fb4b74",
    bg: "#2a1622",
    border: "#55243b",
    tile: "#3b1b2b",
  },
  anti_infective: {
    icon: "bug",
    main: "#2dd4bf",
    bg: "#0f2a2a",
    border: "#1b4a48",
    tile: "#153a38",
  },
  psychiatric: {
    icon: "brain",
    main: "#a78bfa",
    bg: "#1e1936",
    border: "#3b2f6b",
    tile: "#2a2350",
  },
  neurology: {
    icon: "brain",
    main: "#a78bfa",
    bg: "#211a36",
    border: "#44306b",
    tile: "#2d214d",
  },
  nutrition: {
    icon: "apple",
    main: "#a3e635",
    bg: "#1b2a14",
    border: "#36521f",
    tile: "#253a18",
  },
  dermatology: {
    icon: "sparkles",
    main: "#fbbf24",
    bg: "#2a2013",
    border: "#553d17",
    tile: "#3a2b16",
  },
  respiratory: {
    icon: "lungs",
    main: "#22d3ee",
    bg: "#102a33",
    border: "#1e4a5c",
    tile: "#163a47",
  },
  pain_relief: {
    icon: "pill",
    main: "#f87171",
    bg: "#2c1618",
    border: "#5b2529",
    tile: "#3d1c1f",
  },
  immunology: {
    icon: "shield",
    main: "#34d399",
    bg: "#102a1d",
    border: "#1d4a32",
    tile: "#163a28",
  },
  endocrinology: {
    icon: "activity",
    main: "#c084fc",
    bg: "#241735",
    border: "#452a63",
    tile: "#321f4a",
  },
  gastroenterology: {
    icon: "activity",
    main: "#fb923c",
    bg: "#2c1d12",
    border: "#58371d",
    tile: "#3d2817",
  },
  urology: {
    icon: "droplets",
    main: "#38bdf8",
    bg: "#102536",
    border: "#1d4560",
    tile: "#163349",
  },
  ophthalmology: {
    icon: "eye",
    main: "#60a5fa",
    bg: "#14233c",
    border: "#254273",
    tile: "#1b3050",
  },
  gynecology: {
    icon: "heart",
    main: "#f472b6",
    bg: "#2c1826",
    border: "#5a2a47",
    tile: "#3d1f33",
  },
  orthopedics: {
    icon: "bone",
    main: "#d6b28a",
    bg: "#28211b",
    border: "#4f4033",
    tile: "#362d24",
  },
  hematology: {
    icon: "droplets",
    main: "#f87171",
    bg: "#2b1616",
    border: "#592626",
    tile: "#3b1c1c",
  },
  oncology: {
    icon: "microscope",
    main: "#e879f9",
    bg: "#2a1830",
    border: "#552c5f",
    tile: "#3b2142",
  },
  general: {
    icon: "stethoscope",
    main: "#94a3b8",
    bg: "#1b2230",
    border: "#334155",
    tile: "#252f40",
  },
};

export function categoryVisual(id) {
  return CATEGORY_VISUALS[id] || CATEGORY_VISUALS.general;
}

export function categoryName(id) {
  const names = {
    cardiovascular: "Cardiovascular",
    anti_infective: "Anti Infective",
    psychiatric: "Psychiatric",
    neurology: "Neurology",
    nutrition: "Nutrition",
    dermatology: "Dermatology",
    respiratory: "Respiratory",
    pain_relief: "Pain Relief",
    immunology: "Immunology",
    endocrinology: "Endocrinology",
    gastroenterology: "Gastroenterology",
    urology: "Urology",
    ophthalmology: "Ophthalmology",
    gynecology: "Gynecology",
    orthopedics: "Orthopedics",
    hematology: "Hematology",
    oncology: "Oncology",
    general: "General",
  };
  return names[id] || id;
}
