/** @type {import('tailwindcss').Config} */
const token = (name) => `rgb(var(--tulumi-${name}) / <alpha-value>)`;

export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        // Botanical green primary action token (high-contrast light & dark)
        botanical: {
          DEFAULT: token("botanical"),
          hover: token("botanical-hover"),
          fg: token("botanical-fg"),
        },
        // Primary Tulumi blue tones
        slatejp: {
          DEFAULT: token("slatejp"),
          dark: token("slatejp-dark"),
          mid: token("slatejp-mid"),
        },
        "deep-slate": token("slatejp"),
        dusty: {
          DEFAULT: token("dusty"),
          strong: token("dusty-strong"),
          hover: token("dusty-hover"),
          deep: token("dusty-deep"),
          border: token("dusty-border"),
        },
        "dusty-blue": token("dusty-strong"),
        bluejp: {
          muted: token("bluejp-muted"),
          gray: token("bluejp-gray"),
          soft: token("bluejp-soft"),
          pale: token("bluejp-pale"),
          mist: token("bluejp-mist"),
        },
        "pale-blue": token("bluejp-pale"),
        "soft-blue": token("bluejp-soft"),
        mist: token("bluejp-gray"),
        // Warm paper / night slate neutrals
        cream: token("cream"),
        "cream-deep": token("linen"),
        ivory: token("ivory"),
        linen: token("linen"),
        grayblue: token("grayblue"),
        warmgray: token("warmgray"),
        // Supporting botanical accents
        sage: {
          DEFAULT: token("sage"),
          tile: token("sage-tile"),
          accent: token("sage-accent"),
          deep: token("sage-deep"),
          border: token("sage-border"),
        },
        mint: {
          DEFAULT: token("sage"),
          tile: token("sage-tile"),
          border: token("sage-border"),
        },
        tulip: {
          DEFAULT: token("tulip"),
          tile: token("tulip-tile"),
          accent: token("tulip-accent"),
          deep: token("tulip-deep"),
          border: token("tulip-border"),
        },
        peach: {
          DEFAULT: token("tulip"),
          tile: token("tulip-tile"),
          border: token("tulip-border"),
        },
        lavender: {
          DEFAULT: token("lavender"),
          tile: token("lavender-tile"),
          border: token("lavender-border"),
        },
        champagne: {
          DEFAULT: token("champagne"),
          accent: token("champagne-accent"),
          deep: token("champagne-deep"),
          soft: token("champagne-soft"),
          border: token("champagne-border"),
        },
        // High-contrast accessible text scale (light & dark)
        ink: {
          DEFAULT: token("ink"),
          heading: token("ink-heading"),
          secondary: token("ink-secondary"),
          soft: token("ink-secondary"),
          muted: token("ink-muted"),
          label: token("ink-label"),
        },
        umber: {
          DEFAULT: token("umber"),
          soft: token("umber-soft"),
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', '"Noto Sans JP"', "system-ui", "sans-serif"],
        jp: ['"Noto Sans JP"', '"Hiragino Sans"', '"Yu Gothic"', "sans-serif"],
      },
      boxShadow: {
        subtle: "var(--tulumi-shadow-subtle)",
        card: "var(--tulumi-shadow-layered)",
        layered: "var(--tulumi-shadow-layered)",
        "layered-lg": "var(--tulumi-shadow-layered-lg)",
        dock: "var(--tulumi-shadow-dock)",
      },
    },
  },
  plugins: [],
};
