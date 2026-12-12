import "server-only";
import { QueryClient } from "@tanstack/react-query";
import { cache } from "react";

export const requestQueryClient = cache(() => new QueryClient());
