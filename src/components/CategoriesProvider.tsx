"use client";

import { createContext, useContext } from "react";
import type { CategoryLists } from "@/lib/categories";

const Context = createContext<CategoryLists>({ despesa: ["Outros"], receita: ["Outros"] });

export function CategoriesProvider({ value, children }: { value: CategoryLists; children: React.ReactNode }) {
  return <Context value={value}>{children}</Context>;
}

export function useCategories(): CategoryLists {
  return useContext(Context);
}
