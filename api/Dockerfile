# ==============================================================================
# ROOMIGO ABANCAY - DOCKERFILE FOR RENDER.COM & PRODUCTION
# Multi-stage build para Spring Boot 4.0.6 (Java 25)
# ==============================================================================

# Paso 1: Etapa de Compilación con Maven y Temurin JDK 25
FROM maven:3.9-eclipse-temurin-25 AS builder
WORKDIR /build

# Copiar descriptor de dependencias para aprovechar la caché de capas Docker
COPY pom.xml .
RUN mvn dependency:go-offline -B

# Copiar el código fuente y compilar el JAR de producción sin ejecutar tests
COPY src ./src
RUN mvn clean package -DskipTests -B

# Paso 2: Imagen Ligera de Ejecución (JRE 25 Jammy)
FROM eclipse-temurin:25-jre-jammy
WORKDIR /app

# Crear usuario sin privilegios por seguridad
RUN addgroup --system spring && adduser --system spring --ingroup spring
USER spring:spring

# Copiar el artefacto empaquetado desde la etapa de construcción
COPY --from=builder /build/target/*.jar app.jar

# Render asigna la variable PORT (10000); en local se usa 8081
ENV PORT=8081
EXPOSE 8081 10000

# Flags de JVM pensados para el plan gratis de Render (512 MB, 0,1 CPU):
# - heap al 60 % (el resto lo usan metaspace, hilos y buffers; en el ensayo con 512 MB usó ~245 MB en total)
# - SerialGC y pilas de 512 KB: menos memoria fija que G1 con una sola CPU
# - TieredStopAtLevel=1: arranque bastante más rápido con poca CPU
# - zona horaria de Perú (fechas de avisos y pagos) e IPv4 para el pooler de Supabase
ENV JAVA_TOOL_OPTIONS="-XX:+UseContainerSupport -XX:MaxRAMPercentage=60.0 -XX:+UseSerialGC -Xss512k -XX:TieredStopAtLevel=1 -Duser.timezone=America/Lima -Djava.net.preferIPv4Stack=true"
ENTRYPOINT ["java", "-jar", "app.jar"]
