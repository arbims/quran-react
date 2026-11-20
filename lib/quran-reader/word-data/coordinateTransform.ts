import { MushafPageImageCrop } from './mushafPageImageCrop';

export type ScreenRect = { x: number; y: number; width: number; height: number };

/** Calage word_data → pixels du WebP déjà recadré → écran. */
export class MushafPageCoordinateTransform {
  constructor(
    readonly layoutWidth: number,
    readonly layoutHeight: number,
    readonly destWidth: number,
    readonly destHeight: number,
    readonly filePage: number
  ) {}

  private get left() {
    return MushafPageImageCrop.leftForPage(this.filePage);
  }
  private get top() {
    return MushafPageImageCrop.top;
  }
  private get contentWidth() {
    return MushafPageImageCrop.contentWidthForPage(this.filePage);
  }
  private get contentHeight() {
    return MushafPageImageCrop.contentHeight;
  }

  layoutToScreen(x: number, y: number): { x: number; y: number } {
    const sourceX = (x / this.layoutWidth) * MushafPageImageCrop.sourceWidth;
    const sourceY = (y / this.layoutHeight) * MushafPageImageCrop.sourceHeight;
    const croppedX = sourceX - this.left;
    const croppedY = sourceY - this.top;
    return {
      x: (croppedX / this.contentWidth) * this.destWidth,
      y: (croppedY / this.contentHeight) * this.destHeight,
    };
  }

  layoutRectToScreen(rect: number[]): ScreenRect {
    if (rect.length < 4) return { x: 0, y: 0, width: 0, height: 0 };
    const topLeft = this.layoutToScreen(rect[0], rect[1]);
    const bottomRight = this.layoutToScreen(rect[0] + rect[2], rect[1] + rect[3]);
    return {
      x: topLeft.x,
      y: topLeft.y,
      width: bottomRight.x - topLeft.x,
      height: bottomRight.y - topLeft.y,
    };
  }
}
