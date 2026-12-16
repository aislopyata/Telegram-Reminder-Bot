export {};

declare global {
  interface Window {
    Telegram?: {
      WebApp?: {
        initData: string;
        version?: string;
        isExpanded?: boolean;
        isFullscreen?: boolean;
        ready: () => void;
        expand: () => void;
        disableVerticalSwipes?: () => void;
        requestFullscreen?: () => void;
        isVersionAtLeast?: (version: string) => boolean;
        setHeaderColor?: (color: string) => void;
        setBackgroundColor?: (color: string) => void;
        setBottomBarColor?: (color: string) => void;
      };
    };
  }
}
