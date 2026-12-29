/** @type {import('tailwindcss').Config} */
const token = (name) => `rgb(var(--tulumi-${name}) / <alpha-value>)`;

export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        // Primary fresh light green action token (accessible dark charcoal fg on light green)
        botanical: {
          DEFAULT: token("botanical"),
          hover: token("botanical-hover"),
          fg: token("botanical-fg"),
        },
        brand: {
          DEFAULT: token("green"),
          soft: token("green-soft"),
          border: token("green-border"),
          deep: token("green-deep"),
          fg: token("botanical-fg"),
        },
        // Explicit multi-color Tulumi accent system
        greenjp: {
          DEFAULT: token("green"),
          bright: token("green-bright"),
          soft: token("green-soft"),
          border: token("green-border"),
          deep: token("green-deep"),
        },
        bluejp: {
          DEFAULT: token("blue"),
          muted: token("bluejp-muted"),
          gray: token("bluejp-gray"),
          soft: token("bluejp-soft"),
          pale: token("bluejp-pale"),
          mist: token("bluejp-mist"),
          border: token("blue-border"),
          deep: token("blue-deep"),
        },
        deepblue: {
          DEFAULT: token("deepblue"),
          soft: token("deepblue-soft"),
          border: token("deepblue-border"),
          text: token("deepblue-text"),
        },
        pinkjp: {
          DEFAULT: token("pink"),
          soft: token("pink-soft"),
          border: token("pink-border"),
          text: token("pink-text"),
        },
        yellowjp: {
          DEFAULT: token("yellow"),
          soft: token("yellow-soft"),
          border: token("yellow-border"),
          text: token("yellow-text"),
        },
        coraljp: {
          DEFAULT: token("coral"),
          soft: token("coral-soft"),
          border: token("coral-border"),
          text: token("coral-text"),
        },
        purplejp: {
          DEFAULT: token("purple"),
          soft: token("purple-soft"),
          border: token("purple-border"),
          text: token("purple-text"),
        },
        tealjp: {
          DEFAULT: token("teal"),
          soft: token("teal-soft"),
          border: token("teal-border"),
          text: token("teal-text"),
        },
        // Compatibility aliases mapped to the bright, colorful system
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
        "pale-blue": token("bluejp-pale"),
        "soft-blue": token("bluejp-soft"),
        mist: token("bluejp-gray"),
        // Clean white & light gray neutrals (charcoal navy in dark mode)
        cream: token("cream"),
        "cream-deep": token("linen"),
        ivory: token("ivory"),
        linen: token("linen"),
        grayblue: token("grayblue"),
        warmgray: token("warmgray"),
        // Supporting soft tints mapped cleanly
        sage: {
          DEFAULT: token("sage"),
          soft: token("green-soft"),
          tile: token("sage-tile"),
          accent: token("sage-accent"),
          deep: token("sage-deep"),
          border: token("sage-border"),
        },
        terracotta: {
          DEFAULT: token("coral"),
          soft: token("coral-soft"),
          border: token("coral-border"),
          text: token("coral-text"),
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
          DEFAULT: token("coral-soft"),
          tile: token("coral"),
          border: token("coral-border"),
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
