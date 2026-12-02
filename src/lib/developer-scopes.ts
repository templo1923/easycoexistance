export const API_SCOPES = [
  { key: "connections:read", label: "Leer conexiones" },
  { key: "tenants:read", label: "Leer clientes" },
  { key: "tenants:write", label: "Crear y editar clientes" },
  { key: "links:write", label: "Crear enlaces de onboarding" },
  { key: "events:read", label: "Leer eventos" },
] as const;

export type ApiScope = (typeof API_SCOPES)[number]["key"];

export const DEFAULT_API_SCOPES: ApiScope[] = [
  "connections:read",
  "tenants:read",
  "tenants:write",
  "links:write",
  "events:read",
];

export function isApiScope(value: string): value is ApiScope {
  return API_SCOPES.some((scope) => scope.key === value);
}
