class ApiError(Exception):
    def __init__(self, status: int, message: str, errors: list | None = None):
        self.status = status
        self.message = message
        self.errors = errors
