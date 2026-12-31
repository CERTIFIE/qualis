import type { Camera } from "../../types/camera";
import type { GridNode } from "../types/grid-node";
import type { Spot } from "../../types/spot";

/** The triangles of the grid seen from above, smaller far away. */
export class Perspective {
  private readonly camera: Camera;

  constructor(camera: Camera) {
    this.camera = camera;
  }

  spot({ c, r }: GridNode): Spot {
    const { width, zoom, near, step, column, row, offset } = this.camera;
    const scale = zoom / (near + step * r);

    return { x: width / 2 + c * column * scale, y: scale * row - offset, scale };
  }

  /** The node nearest to a point of the canvas. */
  nodeAt(x: number, y: number): GridNode {
    const { width, zoom, near, step, column, row, offset } = this.camera;
    const nearRow = Math.floor(((zoom * row) / (y + offset) - near) / step);
    let best = { c: 0, r: 0, far: Number.POSITIVE_INFINITY };

    for (let r = nearRow - 1; r <= nearRow + 2; r++) {
      const nearColumn = Math.floor((x - width / 2) / (column * this.spot({ c: 0, r }).scale));

      for (let c = nearColumn - 1; c <= nearColumn + 2; c++) {
        const spot = this.spot({ c, r });
        const far = Math.hypot(spot.x - x, spot.y - y);

        if ((c + r) % 2 === 0 && far < best.far) {
          best = { c, r, far };
        }
      }
    }

    return { c: best.c, r: best.r };
  }

  /** The columns that a row needs at each side of the middle to cover the canvas. */
  columnsOf(r: number): number {
    return Math.ceil(this.camera.width / 2 / (this.camera.column * this.spot({ c: 0, r }).scale)) + 3;
  }
}
