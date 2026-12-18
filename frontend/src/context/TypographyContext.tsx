import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  fetchEngagementSummary,
  updateEngagementSettings,
  type FontSizeOption,
} from "../api/engagement";
import { useAuth } from "./AuthContext";

const FONT_SIZE_KEY = "tulumi_font_size";
const JP_FONT_SIZE_KEY = "tulumi_jp_font_size";

const VALID_SIZES: FontSizeOption[] = ["small", "default", "large", "xlarge"];

function readSavedSize(key: string): FontSizeOption {
  try {
    const val = localStorage.getItem(key) as FontSizeOption | null;
    if (val && VALID_SIZES.includes(val)) return val;
  } catch {
    // ignore
  }
  return "default";
}

function applyTypographyAttributes(
  fontSize: FontSizeOption,
  jpFontSize: FontSizeOption
) {
  if (typeof document === "undefined") return;
  document.documentElement.setAttribute("data-font-size", fontSize);
  document.documentElement.setAttribute("data-jp-size", jpFontSize);
}

interface TypographyContextValue {
  fontSize: FontSizeOption;
  jpFontSize: FontSizeOption;
  setFontSize: (size: FontSizeOption) => Promise<void>;
  setJpFontSize: (size: FontSizeOption) => Promise<void>;
}

const TypographyContext = createContext<TypographyContextValue | undefined>(
  undefined
);

export function TypographyProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [fontSize, setFontSizeState] = useState<FontSizeOption>(() =>
    readSavedSize(FONT_SIZE_KEY)
  );
  const [jpFontSize, setJpFontSizeState] = useState<FontSizeOption>(() =>
    readSavedSize(JP_FONT_SIZE_KEY)
  );

  // Apply immediately on mount and whenever values change
  useEffect(() => {
    applyTypographyAttributes(fontSize, jpFontSize);
  }, [fontSize, jpFontSize]);

  // Sync from server account whenever user logs in or switches devices
  useEffect(() => {
    if (!user) return;
    let active = true;
    fetchEngagementSummary()
      .then((summary) => {
        if (!active) return;
        if (summary.font_size && VALID_SIZES.includes(summary.font_size)) {
          setFontSizeState(summary.font_size);
          localStorage.setItem(FONT_SIZE_KEY, summary.font_size);
        }
        if (
          summary.jp_font_size &&
          VALID_SIZES.includes(summary.jp_font_size)
        ) {
          setJpFontSizeState(summary.jp_font_size);
          localStorage.setItem(JP_FONT_SIZE_KEY, summary.jp_font_size);
        }
      })
      .catch(() => {
        // Keep cached local preference if offline
      });
    return () => {
      active = false;
    };
  }, [user]);

  async function setFontSize(size: FontSizeOption) {
    setFontSizeState(size);
    localStorage.setItem(FONT_SIZE_KEY, size);
    applyTypographyAttributes(size, jpFontSize);
    if (user) {
      try {
        await updateEngagementSettings({ font_size: size });
      } catch {
        // Local preference still applied
      }
    }
  }

  async function setJpFontSize(size: FontSizeOption) {
    setJpFontSizeState(size);
    localStorage.setItem(JP_FONT_SIZE_KEY, size);
    applyTypographyAttributes(fontSize, size);
    if (user) {
      try {
        await updateEngagementSettings({ jp_font_size: size });
      } catch {
        // Local preference still applied
      }
    }
  }

  return (
    <TypographyContext.Provider
      value={{ fontSize, jpFontSize, setFontSize, setJpFontSize }}
    >
      {children}
    </TypographyContext.Provider>
  );
}

export function useTypography(): TypographyContextValue {
  const ctx = useContext(TypographyContext);
  if (!ctx) {
    throw new Error("useTypography must be used within TypographyProvider");
  }
  return ctx;
}
