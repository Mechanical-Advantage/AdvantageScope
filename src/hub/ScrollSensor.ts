// Copyright (c) 2021-2026 Littleton Robotics
// http://github.com/Mechanical-Advantage
//
// Use of this source code is governed by a BSD
// license that can be found in the LICENSE file
// at the root directory of this project.

export default class ScrollSensor {
  private SIZE_PX = 1000000;
  private RESET_MS = 1000;

  private container: HTMLElement;
  private callback: (dx: number, dy: number, isPan: boolean, cursorX: number, cursorY: number) => void;
  private mouseControl: ScrollSensorMouseControl;

  private lastScrollUpdate = 0;
  private resetNext = false;
  private lastScrollLeft: number = 0;
  private lastScrollTop: number = 0;

  private panActive = false;
  private panLastCursorX = 0;
  private panLastCursorY = 0;

  private lastCursorX = 0;
  private lastCursorY = 0;

  private isTouchScroll = false;
  private pinchActive = false;
  private pinchLastDistance: number | null = null;
  private pinchLastCenter: [number, number] | null = null;

  /**
   * Creates a new ScrollSensor.
   * @param container The container element. The overflow should be "scroll" and the scrollbar should be hidden. The child element should have the dimensions 1000000x1000000px.
   * @param callback A function to be called after each scroll event, with the relative change in x and y.
   * @param mouseControl The mouse control mode for drag-panning.
   */
  constructor(
    container: HTMLElement,
    callback: (dx: number, dy: number, isPan: boolean, cursorX: number, cursorY: number) => void,
    mouseControl: ScrollSensorMouseControl = ScrollSensorMouseControl.PanX
  ) {
    this.container = container;
    this.callback = callback;
    this.mouseControl = mouseControl;

    // Scroll events
    this.resetNext = true;
    this.container.addEventListener("scroll", () => {
      this.update();
    });

    // Prevent capturing spacebar
    this.container.addEventListener("keydown", (event) => {
      if (event.code === "Space") {
        event.preventDefault();
      }
    });

    // Mouse controls
    if (mouseControl !== ScrollSensorMouseControl.None) {
      container.addEventListener("mousedown", (event) => {
        if (event.shiftKey) return;
        this.panActive = true;
        let x = event.clientX - container.getBoundingClientRect().x;
        let y = event.clientY - container.getBoundingClientRect().y;
        this.panLastCursorX = x;
        this.panLastCursorY = y;
      });
      container.addEventListener("mouseleave", () => {
        this.panActive = false;
      });
      container.addEventListener("mouseup", () => {
        this.panActive = false;
      });
      container.addEventListener("mousemove", (event) => {
        let cursorX = event.clientX - container.getBoundingClientRect().x;
        let cursorY = event.clientY - container.getBoundingClientRect().y;
        this.lastCursorX = cursorX;
        this.lastCursorY = cursorY;

        if (this.panActive) {
          let dx = this.panLastCursorX - cursorX;
          let dy = mouseControl === ScrollSensorMouseControl.PanXY ? this.panLastCursorY - cursorY : 0;
          callback(dx, dy, true, cursorX, cursorY);
          this.panLastCursorX = cursorX;
          this.panLastCursorY = cursorY;
        }
      });

      // Touch controls (native 1-finger pan with OS inertia, 2-finger pinch-to-zoom)
      container.style.touchAction = mouseControl === ScrollSensorMouseControl.PanXY ? "pan-x pan-y" : "pan-x";
      container.addEventListener(
        "wheel",
        () => {
          this.isTouchScroll = false;
        },
        { passive: true }
      );
      container.addEventListener("pointerdown", (event) => {
        if (event.pointerType !== "touch") {
          this.isTouchScroll = false;
        }
      });
      const getPinchMetrics = (touches: TouchList): { distance: number; center: [number, number] } => {
        let t0 = touches[0];
        let t1 = touches[1];
        return {
          distance: Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY),
          center: [(t0.clientX + t1.clientX) / 2, (t0.clientY + t1.clientY) / 2]
        };
      };
      container.addEventListener(
        "touchstart",
        (event) => {
          this.isTouchScroll = true;
          if (event.touches.length === 2) {
            let { distance, center } = getPinchMetrics(event.touches);
            this.pinchActive = true;
            this.pinchLastDistance = distance;
            this.pinchLastCenter = center;
          }
        },
        { passive: true }
      );
      container.addEventListener(
        "touchmove",
        (event) => {
          if (event.touches.length === 2) {
            event.preventDefault();
            let { distance, center } = getPinchMetrics(event.touches);
            if (this.pinchLastDistance !== null && this.pinchLastCenter !== null) {
              let rect = container.getBoundingClientRect();
              let cursorX = center[0] - rect.x;
              let cursorY = center[1] - rect.y;
              this.lastCursorX = cursorX;
              this.lastCursorY = cursorY;

              let deltaDist = distance - this.pinchLastDistance;
              let panDx = this.pinchLastCenter[0] - center[0];
              let panDy = this.pinchLastCenter[1] - center[1];
              let zoomDy = -deltaDist * 2.5;

              if (mouseControl === ScrollSensorMouseControl.PanXY) {
                if (zoomDy !== 0) {
                  callback(0, zoomDy, false, cursorX, cursorY);
                }
                if (panDx !== 0 || panDy !== 0) {
                  callback(panDx, panDy, true, cursorX, cursorY);
                }
              } else {
                callback(panDx, zoomDy, false, cursorX, cursorY);
              }
            }
            this.pinchActive = true;
            this.pinchLastDistance = distance;
            this.pinchLastCenter = center;
          }
        },
        { passive: false }
      );
      const endTouch = (event: TouchEvent) => {
        if (event.touches.length < 2 && this.pinchActive) {
          this.pinchActive = false;
          this.pinchLastDistance = null;
          this.pinchLastCenter = null;
          this.resetNext = true;
        }
      };
      container.addEventListener("touchend", endTouch, { passive: true });
      container.addEventListener("touchcancel", endTouch, { passive: true });
    }
  }

  /** Should be called periodically to trigger resets. */
  periodic() {
    let currentTime = new Date().getTime();
    if (this.resetNext || currentTime - this.lastScrollUpdate > this.RESET_MS) {
      this.resetNext = false;
      this.reset();
    }
  }

  /** Measure the scroll and update if necessary. */
  private update() {
    this.lastScrollUpdate = new Date().getTime();

    // Reset if necessary
    if (this.resetNext) {
      this.resetNext = false;
      this.reset();
    }

    // Ignore native scroll updates during a two-finger pinch gesture
    if (this.pinchActive) {
      this.lastScrollLeft = this.container.scrollLeft;
      this.lastScrollTop = this.container.scrollTop;
      return;
    }

    // Exit if not visible (cannot get scroll position)
    if (this.container.offsetWidth === 0 && this.container.offsetHeight === 0) {
      this.resetNext = true;
      return;
    }

    // Measure scroll movement
    let dx = this.container.scrollLeft - this.lastScrollLeft;
    let dy = this.container.scrollTop - this.lastScrollTop;
    this.lastScrollLeft = this.container.scrollLeft;
    this.lastScrollTop = this.container.scrollTop;
    if (this.isTouchScroll && this.mouseControl === ScrollSensorMouseControl.PanXY) {
      this.callback(dx, dy, true, this.lastCursorX, this.lastCursorY);
    } else if (this.isTouchScroll && this.mouseControl === ScrollSensorMouseControl.PanX) {
      this.callback(dx, 0, true, this.lastCursorX, this.lastCursorY);
    } else {
      this.callback(dx, dy, false, this.lastCursorX, this.lastCursorY);
    }
  }

  /** Moves the scroll position to the center. */
  private reset() {
    let middle = this.SIZE_PX / 2;
    let isRtl = this.container.ownerDocument ? this.container.ownerDocument.documentElement.dir === "rtl" : false;
    let targetScrollLeft = isRtl ? -middle : middle;
    this.container.scrollLeft = targetScrollLeft;
    this.container.scrollTop = middle;
    this.lastScrollLeft = targetScrollLeft;
    this.lastScrollTop = middle;
  }
}

export enum ScrollSensorMouseControl {
  None,
  PanX,
  PanXY
}
