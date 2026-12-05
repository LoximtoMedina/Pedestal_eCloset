/* ==========================================================================
   1. DEPENDENCIAS
   ========================================================================== */
import { ActionIcon, Menu, useComputedColorScheme, useMantineColorScheme } from '@mantine/core';
import { IconCheck, IconDeviceDesktop, IconMoon, IconSun } from '@tabler/icons-react';

/* ==========================================================================
   2. TIPOS
   ========================================================================== */
type ThemeOption = 'auto' | 'light' | 'dark';

/* ==========================================================================
   3. COMPONENTE: menú de tema (Sistema / Claro / Oscuro)
   --------------------------------------------------------------------------
   El icono muestra el tema que se está viendo; por defecto manda el sistema.
   ========================================================================== */
function ThemeToggle() {
  const { colorScheme, setColorScheme } = useMantineColorScheme();
  const computedScheme = useComputedColorScheme('light');
  const CurrentIcon = computedScheme === 'dark' ? IconMoon : IconSun;

  // aplica la preferencia elegida y cierra el menú
  const options: { value: ThemeOption; label: string; icon: typeof IconSun }[] = [
    { value: 'auto', label: 'Sistema', icon: IconDeviceDesktop },
    { value: 'light', label: 'Claro', icon: IconSun },
    { value: 'dark', label: 'Oscuro', icon: IconMoon },
  ];

  return (
    <Menu position="bottom-end" withArrow shadow="md" width={170}>
      <Menu.Target>
        <ActionIcon
          variant="default"
          size="lg"
          radius="md"
          aria-label="Cambiar tema de la interfaz"
          className="themeToggleBtn"
        >
          <CurrentIcon size={18} stroke={1.6} />
        </ActionIcon>
      </Menu.Target>

      <Menu.Dropdown>
        <Menu.Label>Tema</Menu.Label>
        {options.map((option) => {
          const OptionIcon = option.icon;

          return (
            <Menu.Item
              key={option.value}
              leftSection={<OptionIcon size={15} stroke={1.6} />}
              rightSection={
                colorScheme === option.value ? <IconCheck size={14} stroke={2} /> : null
              }
              onClick={() => setColorScheme(option.value)}
            >
              {option.label}
            </Menu.Item>
          );
        })}
      </Menu.Dropdown>
    </Menu>
  );
}

export default ThemeToggle;
