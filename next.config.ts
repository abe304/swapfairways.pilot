import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      // La tarjeta GHIN se reduce en el navegador antes de subirla, pero una
      // captura grande puede pasar de 1 MB (el límite por defecto).
      bodySizeLimit: "4mb",
    },
  },
};

export default nextConfig;
