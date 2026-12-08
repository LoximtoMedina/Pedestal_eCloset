# syntax=docker/dockerfile:1.7

# ---------- 1) Frontend (React + Vite) ----------
FROM node:22-alpine AS frontend
WORKDIR /src/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# ---------- 2) Backend (.NET) ----------
FROM mcr.microsoft.com/dotnet/sdk:11.0 AS backend
WORKDIR /src
COPY backend/Pedestal.Api.csproj backend/
RUN dotnet restore backend/Pedestal.Api.csproj
COPY backend/ backend/
RUN dotnet publish backend/Pedestal.Api.csproj -c Release -o /app/publish /p:UseAppHost=false

# ---------- 3) Runtime: API + SPA en el mismo contenedor ----------
FROM mcr.microsoft.com/dotnet/aspnet:11.0 AS final
WORKDIR /app

ENV ASPNETCORE_ENVIRONMENT=Production
ENV ASPNETCORE_URLS=http://+:8080
EXPOSE 8080

COPY --from=backend /app/publish ./
# El backend sirve el frontend compilado desde wwwroot.
COPY --from=frontend /src/frontend/dist ./wwwroot

ENTRYPOINT ["dotnet", "Pedestal.Api.dll"]
