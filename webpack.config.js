const path = require("path");
const CopyWebpackPlugin = require("copy-webpack-plugin");

const config = {
  entry: "./src/index.ts",
  output: {
    path: path.resolve(__dirname, "dist"),
    filename: "bundle.js",
    chunkFilename: "[name].[contenthash:8].js",
    // absolute: a game opened at /shooter must not look for its files under /shooter/
    publicPath: "/",
  },
  module: {
    rules: [
      {
        test: /\.ts$/,
        loader: "ts-loader",
        exclude: /node_modules/,
      },
      {
        test: /\.(fbx|hdr|jpe?g|png|woff2)$/i,
        type: "asset/resource",
        generator: {
          filename: "assets/[name].[contenthash:8][ext]",
        },
      },
    ],
  },
  resolve: {
    extensions: [".ts", ".js"],
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
    fallback: {
      fs: false,
      path: false, // ammo.js probes for node's path module
    },
  },
  devServer: {
    static: false,
    historyApiFallback: true,
  },
  plugins: [
    new CopyWebpackPlugin({
      patterns: [
        {
          from: path.resolve(__dirname, "public"),
        },
      ],
    }),
  ],
};

module.exports = config;
