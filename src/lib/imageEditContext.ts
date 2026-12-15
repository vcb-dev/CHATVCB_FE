import { createContext, useContext } from 'react';

/** Opens the image editor for a photo from the chat image viewer. Missing outside the chat screen. */
export type ImageEditContextValue = { open: (src: string) => void };

export const ImageEditContext = createContext<ImageEditContextValue | null>(null);

export function useImageEdit(): ImageEditContextValue | null {
  return useContext(ImageEditContext);
}
