declare module 'imagetracerjs' {
  interface TraceOptions {
    ltres?: number;
    qtres?: number;
    pathomit?: number;
    rightangleenhance?: boolean;
    colorsampling?: number;
    numberofcolors?: number;
    colorquantcycles?: number;
    layering?: number;
    strokewidth?: number;
    linefilter?: boolean;
    roundcoords?: number;
    viewbox?: boolean;
    desc?: boolean;
    pal?: { r: number; g: number; b: number; a: number }[];
  }
  interface ImageTracerApi {
    imagedataToSVG(image: ImageData, options?: TraceOptions): string;
  }
  const ImageTracer: ImageTracerApi;
  export default ImageTracer;
}
