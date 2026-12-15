import { ConfigProvider, theme, type ThemeConfig } from 'antd';
import type { ReactNode } from 'react';
import { useThemeMode, type ResolvedTheme } from './themeMode';

const shared: ThemeConfig['token'] = {
  colorPrimary: '#006fd6',
  colorInfo: '#006fd6',
  colorLink: '#005cb3',
  colorSuccess: '#31a24c',
  colorError: '#f02849',
  colorWarning: '#f7b928',
  borderRadius: 8,
  borderRadiusLG: 12,
  borderRadiusSM: 4,
  fontSize: 14,
  controlHeight: 32,
  fontFamily:
    "'Be Vietnam Pro', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
  motionDurationMid: '0.14s',
};

const sharedComponents: ThemeConfig['components'] = {
  Button: { primaryShadow: 'none', defaultShadow: 'none', dangerShadow: 'none' },
  Tabs: { horizontalItemPadding: '10px 0', titleFontSize: 14 },
  Modal: { titleFontSize: 16 },
  Tooltip: { fontSize: 12 },
};

// Giữ khớp với biến --ui-* trong src/styles/ui.css
const themes: Record<ResolvedTheme, ThemeConfig> = {
  light: {
    algorithm: theme.defaultAlgorithm,
    token: {
      ...shared,
      colorText: '#37352f',
      colorTextSecondary: '#6b6a66',
      colorTextTertiary: '#8c8b87',
      colorBorder: '#d3d3cf',
      colorBorderSecondary: 'rgba(60, 60, 67, 0.12)',
      colorBgLayout: '#f5f5f3',
    },
    components: {
      ...sharedComponents,
      // Mục đang chọn: phủ xám nhẹ, chữ giữ màu chữ thường (kiểu Perk)
      Menu: { itemSelectedBg: 'rgba(55, 53, 47, 0.07)', itemSelectedColor: '#37352f', itemBorderRadius: 8 },
      Table: {
        headerBg: '#fafaf9',
        headerColor: '#6b6a66',
        headerSplitColor: 'transparent',
        rowHoverBg: '#f4f4f2',
        cellPaddingBlock: 16,
      },
    },
  },
  dark: {
    algorithm: theme.darkAlgorithm,
    token: {
      ...shared,
      colorLink: '#79b4f2',
      colorText: '#e6e6e4',
      colorTextSecondary: '#a5a4a0',
      colorTextTertiary: '#7f7e7a',
      colorBorder: '#4a4a48',
      colorBorderSecondary: 'rgba(255, 255, 255, 0.09)',
      colorBgLayout: '#191919',
      colorBgContainer: '#202020',
      colorBgElevated: '#262625',
    },
    components: {
      ...sharedComponents,
      Menu: { itemSelectedBg: 'rgba(255, 255, 255, 0.08)', itemSelectedColor: '#e6e6e4', itemBorderRadius: 8 },
      Table: {
        headerBg: '#262625',
        headerColor: '#a5a4a0',
        headerSplitColor: 'transparent',
        rowHoverBg: '#2c2c2b',
        cellPaddingBlock: 16,
      },
    },
  },
};

export function AppTheme({ children }: { children: ReactNode }) {
  const { resolved } = useThemeMode();
  return <ConfigProvider theme={themes[resolved]}>{children}</ConfigProvider>;
}

// Modal.confirm, message.*, notification.* gọi tĩnh nằm ngoài cây React:
// bọc chúng bằng AppTheme để cũng đổi theo giao diện.
ConfigProvider.config({
  holderRender: (children) => <AppTheme>{children}</AppTheme>,
});
