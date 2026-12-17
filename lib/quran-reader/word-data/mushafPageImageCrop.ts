/** Marges du scan source Dhibi (1900×2687), identiques à quran_app / crop.py. */
export const MushafPageImageCrop = {
  sourceWidth: 1900,
  sourceHeight: 2687,
  top: 99,
  bottom: 124,
  leftForPage(filePage: number): number {
    return filePage % 2 === 0 ? 190 : 96;
  },
  rightForPage(filePage: number): number {
    return filePage % 2 === 0 ? 95 : 195;
  },
  contentWidthForPage(filePage: number): number {
    return (
      MushafPageImageCrop.sourceWidth -
      MushafPageImageCrop.leftForPage(filePage) -
      MushafPageImageCrop.rightForPage(filePage)
    );
  },
  contentHeight:
    2687 - 99 - 124,
};

export const MUSHAF_IMAGE_PIXEL_WIDTH = 1615;
export const MUSHAF_IMAGE_PIXEL_HEIGHT = 2464;
