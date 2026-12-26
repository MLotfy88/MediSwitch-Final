"use client";

import { createContext, useContext } from "react";

const AdConfigContext = createContext(null);

export function AdConfigProvider({ config, children }) {
  return (
    <AdConfigContext.Provider value={config}>
      {children}
    </AdConfigContext.Provider>
  );
}

export function useAdConfig() {
  return useContext(AdConfigContext);
}
