/**
 * Software WebGPU cannot present to a canvas: even a page that only clears to red loses its
 * device. Run on the page first, this hands the renderer an ordinary texture instead, and
 * `window.showWebGPUImage()` puts the finished image over the canvas.
 */
export const softwareWebGPU = () => {
  const proto = GPUCanvasContext.prototype;
  const configure = proto.configure;
  const textures = new WeakMap();
  proto.configure = function (o) {
    this.testDevice = o.device;
    this.testFormat = o.format;
    window.testContext = this;
    return configure.call(this, o);
  };
  proto.getCurrentTexture = function () {
    const { width, height } = this.canvas;
    let t = textures.get(this);
    if (!t || t.width !== width || t.height !== height) {
      t = this.testDevice.createTexture({ size: [width, height], format: this.testFormat, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC });
      textures.set(this, t);
    }
    return t;
  };
  window.showWebGPUImage = async () => {
    const c = window.testContext, t = c.getCurrentTexture(), d = c.testDevice;
    const row = Math.ceil((t.width * 4) / 256) * 256;
    const buffer = d.createBuffer({ size: row * t.height, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    const e = d.createCommandEncoder();
    e.copyTextureToBuffer({ texture: t }, { buffer, bytesPerRow: row }, [t.width, t.height]);
    d.queue.submit([e.finish()]);
    await buffer.mapAsync(GPUMapMode.READ);
    const src = new Uint8Array(buffer.getMappedRange());
    let copy = document.querySelector('#webgpu-copy');
    if (!copy) {
      copy = document.createElement('canvas');
      copy.id = 'webgpu-copy';
      copy.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none';
      c.canvas.after(copy);
    }
    copy.width = t.width;
    copy.height = t.height;
    const ctx = copy.getContext('2d'), image = ctx.createImageData(t.width, t.height);
    const swap = c.testFormat.startsWith('bgra');
    for (let y = 0; y < t.height; y++) for (let x = 0; x < t.width; x++) {
      const s = y * row + x * 4, o = (y * t.width + x) * 4;
      image.data[o] = src[s + (swap ? 2 : 0)];
      image.data[o + 1] = src[s + 1];
      image.data[o + 2] = src[s + (swap ? 0 : 2)];
      image.data[o + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
    buffer.destroy();
  };
};
