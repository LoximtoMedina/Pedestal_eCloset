# Genera el script único de la base de datos a partir de los archivos de la
# entrega (carpeta "Base de datos"). El script único es el que se ejecuta en el
# contenedor de SQL Server, así que después de editar cualquier archivo de las
# carpetas hay que volver a correr este script.
#
# Uso (desde cualquier carpeta):
#   powershell -NoProfile -ExecutionPolicy Bypass -File backend\query\Generar_Script_Unico.ps1

$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $MyInvocation.MyCommand.Path

# Orden de ejecución: el mismo de Ejecutar_Todo.sql.
$parts = @(
    'Base de datos\DDL\01_BaseDeDatos.sql',
    'Base de datos\DDL\02_Tablas.sql',
    'Base de datos\DDL\03_Roles.sql',
    'Base de datos\DML\01_Datos.sql',
    'Base de datos\Vistas\01_Vistas.sql',
    'Base de datos\Vistas\02_VistasDeApoyo.sql',
    'Base de datos\Funciones\01_Funciones.sql',
    'Base de datos\Procedimientos\01_Procedimientos.sql'
)

$outFile = Join-Path $root 'Pedestal_eCloset.sql'
$encoding = [System.Text.UTF8Encoding]::new($false)
$builder = [System.Text.StringBuilder]::new()

foreach ($part in $parts) {
    $path = Join-Path $root $part
    if (-not (Test-Path -LiteralPath $path)) {
        throw "No existe el archivo $part"
    }

    [void]$builder.Append([System.IO.File]::ReadAllText($path, $encoding))
    [void]$builder.Append("`n")
}

[System.IO.File]::WriteAllText($outFile, $builder.ToString(), $encoding)
Write-Host "Script único generado: $outFile"
