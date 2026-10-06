import { createContext, useContext } from "react";
import type { Student } from "@/lib/portal-data";
import type { Employee } from "@/lib/staff-data";

// Contexts live outside route files so code-split route chunks share one instance.
export const PortalStudentContext = createContext<Student | null>(null);
export const usePortalStudent = () => useContext(PortalStudentContext)!;

export const EmployeeContext = createContext<Employee | null>(null);
export const useEmployeeCtx = () => useContext(EmployeeContext)!;
