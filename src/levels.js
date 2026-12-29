export const WORLD_WIDTH = 1200;
export const WORLD_HEIGHT = 720;

export const LEVELS = [
  {
    id: 1,
    name: 'Órbita Inaugural',
    subtitle: 'Use a gravidade do planeta azul para curvar a sonda até o farol.',
    launch: { x: 165, y: 520 },
    beacon: { x: 1025, y: 215, radius: 28, captureRadius: 64 },
    maxPower: 520,
    planets: [
      {
        x: 610,
        y: 415,
        radius: 56,
        mass: 52000,
        colorInner: '#7dd3fc',
        colorOuter: '#1d4ed8',
        glow: 'rgba(56, 189, 248, 0.55)',
        ring: { radiusX: 94, radiusY: 26, tilt: -0.28, color: 'rgba(125, 211, 252, 0.35)' }
      }
    ],
    wells: [],
    asteroids: []
  },
  {
    id: 2,
    name: 'Estilingue Binário',
    subtitle: 'Desenhe um "S" entre dois planetas brilhantes para acelerar rumo ao destino.',
    launch: { x: 145, y: 185 },
    beacon: { x: 1045, y: 535, radius: 28, captureRadius: 62 },
    maxPower: 540,
    planets: [
      {
        x: 445,
        y: 355,
        radius: 50,
        mass: 48000,
        colorInner: '#fde68a',
        colorOuter: '#d97706',
        glow: 'rgba(251, 191, 36, 0.55)',
        ring: null
      },
      {
        x: 775,
        y: 350,
        radius: 54,
        mass: 56000,
        colorInner: '#ddd6fe',
        colorOuter: '#6d28d9',
        glow: 'rgba(167, 139, 250, 0.55)',
        ring: { radiusX: 88, radiusY: 24, tilt: 0.34, color: 'rgba(196, 181, 253, 0.35)' }
      }
    ],
    wells: [],
    asteroids: []
  },
  {
    id: 3,
    name: 'Cinturão à Deriva',
    subtitle: 'Sincronize o lançamento para atravessar os asteroides à deriva com assistência orbital.',
    launch: { x: 150, y: 365 },
    beacon: { x: 1040, y: 355, radius: 27, captureRadius: 60 },
    maxPower: 550,
    planets: [
      {
        x: 595,
        y: 505,
        radius: 52,
        mass: 58000,
        colorInner: '#6ee7b7',
        colorOuter: '#047857',
        glow: 'rgba(52, 211, 153, 0.5)',
        ring: { radiusX: 86, radiusY: 22, tilt: -0.18, color: 'rgba(110, 231, 183, 0.32)' }
      }
    ],
    wells: [],
    asteroids: [
      {
        cx: 410,
        cy: 265,
        ampX: 20,
        ampY: 105,
        speed: 0.95,
        phase: 0.2,
        radius: 20,
        seed: 11
      },
      {
        cx: 625,
        cy: 235,
        ampX: 35,
        ampY: 95,
        speed: 1.15,
        phase: 2.3,
        radius: 22,
        seed: 29
      },
      {
        cx: 830,
        cy: 340,
        ampX: 18,
        ampY: 120,
        speed: 0.85,
        phase: 4.1,
        radius: 19,
        seed: 47
      }
    ]
  },
  {
    id: 4,
    name: 'Poço Singular',
    subtitle: 'Contorne o poço gravitacional intenso sem cruzar seu horizonte de eventos.',
    launch: { x: 150, y: 560 },
    beacon: { x: 965, y: 150, radius: 27, captureRadius: 60 },
    maxPower: 570,
    planets: [
      {
        x: 360,
        y: 230,
        radius: 42,
        mass: 36000,
        colorInner: '#bae6fd',
        colorOuter: '#0284c7',
        glow: 'rgba(56, 189, 248, 0.45)',
        ring: null
      }
    ],
    wells: [
      {
        x: 645,
        y: 375,
        radius: 26,
        visualRadius: 92,
        mass: 86000,
        color: '#e879f9'
      }
    ],
    asteroids: [
      {
        cx: 845,
        cy: 345,
        ampX: 25,
        ampY: 100,
        speed: 1.05,
        phase: 1.0,
        radius: 19,
        seed: 63
      }
    ]
  },
  {
    id: 5,
    name: 'Dança de Três Corpos',
    subtitle: 'Combine planetas e um poço central enquanto desvia da patrulha dupla de asteroides.',
    launch: { x: 135, y: 360 },
    beacon: { x: 1055, y: 180, radius: 26, captureRadius: 58 },
    maxPower: 580,
    planets: [
      {
        x: 420,
        y: 525,
        radius: 46,
        mass: 48000,
        colorInner: '#fda4af',
        colorOuter: '#be123c',
        glow: 'rgba(251, 113, 133, 0.5)',
        ring: null
      },
      {
        x: 845,
        y: 500,
        radius: 48,
        mass: 52000,
        colorInner: '#93c5fd',
        colorOuter: '#1e40af',
        glow: 'rgba(96, 165, 250, 0.5)',
        ring: { radiusX: 80, radiusY: 20, tilt: 0.25, color: 'rgba(147, 197, 253, 0.35)' }
      }
    ],
    wells: [
      {
        x: 615,
        y: 255,
        radius: 24,
        visualRadius: 84,
        mass: 72000,
        color: '#38bdf8'
      }
    ],
    asteroids: [
      {
        cx: 355,
        cy: 235,
        ampX: 55,
        ampY: 70,
        speed: 0.9,
        phase: 0.5,
        radius: 18,
        seed: 81
      },
      {
        cx: 790,
        cy: 250,
        ampX: 30,
        ampY: 85,
        speed: 1.1,
        phase: 3.2,
        radius: 19,
        seed: 97
      },
      {
        cx: 620,
        cy: 520,
        ampX: 45,
        ampY: 55,
        speed: 1.0,
        phase: 1.8,
        radius: 18,
        seed: 109
      }
    ]
  },
  {
    id: 6,
    name: 'Farol do Abismo',
    subtitle: 'Desafio final: atravesse dois poços gravitacionais e o corredor de asteroides.',
    launch: { x: 130, y: 585 },
    beacon: { x: 1060, y: 145, radius: 26, captureRadius: 58 },
    maxPower: 600,
    planets: [
      {
        x: 600,
        y: 365,
        radius: 52,
        mass: 64000,
        colorInner: '#fef08a',
        colorOuter: '#ca8a04',
        glow: 'rgba(250, 204, 21, 0.55)',
        ring: { radiusX: 90, radiusY: 24, tilt: -0.32, color: 'rgba(254, 240, 138, 0.36)' }
      }
    ],
    wells: [
      {
        x: 370,
        y: 255,
        radius: 23,
        visualRadius: 78,
        mass: 66000,
        color: '#c084fc'
      },
      {
        x: 845,
        y: 470,
        radius: 23,
        visualRadius: 78,
        mass: 68000,
        color: '#22d3ee'
      }
    ],
    asteroids: [
      {
        cx: 345,
        cy: 475,
        ampX: 42,
        ampY: 65,
        speed: 1.05,
        phase: 0.4,
        radius: 18,
        seed: 121
      },
      {
        cx: 600,
        cy: 165,
        ampX: 70,
        ampY: 36,
        speed: 1.15,
        phase: 2.1,
        radius: 19,
        seed: 137
      },
      {
        cx: 855,
        cy: 245,
        ampX: 35,
        ampY: 75,
        speed: 0.95,
        phase: 4.5,
        radius: 18,
        seed: 151
      },
      {
        cx: 965,
        cy: 340,
        ampX: 22,
        ampY: 95,
        speed: 1.1,
        phase: 1.2,
        radius: 17,
        seed: 169
      }
    ]
  }
];
