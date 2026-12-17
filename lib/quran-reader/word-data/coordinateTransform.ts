export type ScreenRect = { x: number; y: number; width: number; height: number };

/**
 * Les rectangles des mots sont déjà dans les pixels de l'image Hafs
 * (largeur / hauteur du JPEG). On ne fait qu'une mise à l'échelle vers
 * la zone affichée — pas le recadrage du scan قالون.
 */
export class MushafPageCoordinateTransform {
  constructor(
    readonly layoutWidth: number,
    readonly layoutHeight: number,
    readonly destWidth: number,
    readonly destHeight: number,
    readonly filePage: number
  ) {}

  layoutToScreen(x: number, y: number): { x: number; y: number } {
    const lw = this.layoutWidth || 1;
    const lh = this.layoutHeight || 1;
    return {
      x: (x / lw) * this.destWidth,
      y: (y / lh) * this.destHeight,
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
