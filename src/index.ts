import Program from "./program";
// initialize an instance of the application
// assign it to window.program for debug
(window as any).program = new Program();
// start from defined entry point
(window as any).program.main();
