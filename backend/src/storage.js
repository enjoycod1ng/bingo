"use strict";

class Storage {
  constructor() {
    throw new Error("Storage module is disabled in local no-db mode");
  }
}

module.exports = {
  Storage
};
