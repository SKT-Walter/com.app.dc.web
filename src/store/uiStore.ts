import { create } from "zustand";

interface UiState {
  symbol: string;
  reviewDate: string;
  setSymbol: (symbol: string) => void;
  setReviewDate: (date: string) => void;
}

export const useUiStore = create<UiState>((set) => ({
  symbol: "ETHUSDT",
  reviewDate: new Date().toISOString().slice(0, 10),
  setSymbol: (symbol) => set({ symbol }),
  setReviewDate: (reviewDate) => set({ reviewDate }),
}));