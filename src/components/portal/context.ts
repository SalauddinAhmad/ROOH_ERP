import { createContext, useContext } from "react";
import type { Student } from "@/lib/portal-data";

export const PortalStudentContext = createContext<Student | null>(null);
export const usePortalStudent = () => useContext(PortalStudentContext)!;
