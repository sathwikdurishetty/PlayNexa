export class ApiResponse {
  constructor({ success = true, statusCode = 200, message = 'Success', data = null, meta = null }) {
    this.success = success;
    this.statusCode = statusCode;
    this.message = message;
    this.data = data;
    if (meta !== null) {
      this.meta = meta;
    }
  }

  static ok(res, data = null, message = 'Success', meta = null) {
    return res.status(200).json(new ApiResponse({ success: true, statusCode: 200, message, data, meta }));
  }

  static created(res, data = null, message = 'Created', meta = null) {
    return res.status(201).json(new ApiResponse({ success: true, statusCode: 201, message, data, meta }));
  }
}
