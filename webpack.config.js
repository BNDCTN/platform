const webpack = require("webpack");
const path = require("path");
const CopyWebpackPlugin = require("copy-webpack-plugin");

const config = {
  entry: ["react-hot-loader/patch", "./src/index.ts"],
  output: {
    path: path.resolve(__dirname, "dist"),
    filename: "bundle.js",
  },
  module: {
    rules: [
      {
        test: /\.ts(x)?$/,
        loader: "ts-loader",
        exclude: /node_modules/,
      },
      {
        test: /\.(js|jsx)$/,
        use: "babel-loader",
        exclude: /node_modules/,
      },
    ],
  },
  resolve: {
    extensions: [".tsx", ".ts", ".js", ".jsx"],
    alias: {
      "react-dom": "@hot-loader/react-dom",
    },
    fallback: {
      fs: false,
      path: false, // ammo.js seems to also use path
    },
  },
  devServer: {
    contentBase: "dist",
  },
  plugins: [
    new webpack.HotModuleReplacementPlugin(),
    new CopyWebpackPlugin({
      patterns: [
        {
          from: path.resolve(__dirname, "public"),
        },
        {
          from: path.resolve(__dirname, "src/models"),
          to: path.resolve(__dirname, "dist/models"),
        },
      ],
    }),
  ],
};

module.exports = config;
