FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

COPY Backend.Shared/Backend.Shared.csproj Backend.Shared/
COPY Backend.Worker/Backend.Worker.csproj Backend.Worker/
RUN dotnet restore Backend.Worker/Backend.Worker.csproj

COPY Backend.Shared/ Backend.Shared/
COPY Backend.Worker/ Backend.Worker/
WORKDIR /src/Backend.Worker
RUN dotnet publish Backend.Worker.csproj --configuration Release --no-restore --output /app/publish /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/runtime:10.0 AS final
WORKDIR /app
COPY --from=build /app/publish .
USER $APP_UID
ENTRYPOINT ["dotnet", "Backend.Worker.dll"]
