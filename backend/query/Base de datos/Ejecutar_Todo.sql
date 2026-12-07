/* ============================================================================
   PEDESTAL - Ejecución completa de la base de datos
   ----------------------------------------------------------------------------
   Incluye los archivos de la entrega en el orden en que deben ejecutarse.

   Opción A (recomendada): abrir este archivo en SSMS con el modo SQLCMD
   activado (Consulta > Modo SQLCMD) y ejecutarlo.

   Opción B: desde una consola, en la carpeta "Base de datos":
       sqlcmd -S <servidor> -E -i "Ejecutar_Todo.sql"

   Opción C: ejecutar el script único ..\Pedestal_eCloset.sql, que contiene
   exactamente los mismos archivos ya concatenados (es el que usa el
   contenedor de SQL Server).

   Si se edita un archivo de las carpetas, hay que regenerar el script único:
       powershell -NoProfile -ExecutionPolicy Bypass -File ..\Generar_Script_Unico.ps1
   ============================================================================ */

:r .\DDL\01_BaseDeDatos.sql
:r .\DDL\02_Tablas.sql
:r .\DDL\03_Roles.sql
:r .\DML\01_Datos.sql
:r .\Vistas\01_Vistas.sql
:r .\Vistas\02_VistasDeApoyo.sql
:r .\Funciones\01_Funciones.sql
:r .\Procedimientos\01_Procedimientos.sql
