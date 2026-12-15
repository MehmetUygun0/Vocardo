namespace Backend.Services
{
    public enum ServiceResultStatus
    {
        Ok,
        Accepted,
        ValidationError,
        Unauthorized,
        Forbidden,
        NotFound,
        Conflict,
        Error,
        ServiceUnavailable
    }

    public class ServiceResult
    {
        public ServiceResultStatus Status { get; }
        public string? ErrorMessage { get; }
        public object? ErrorPayload { get; }
        public bool IsSuccess => Status is ServiceResultStatus.Ok or ServiceResultStatus.Accepted;

        protected ServiceResult(
            ServiceResultStatus status,
            string? errorMessage = null,
            object? errorPayload = null)
        {
            Status = status;
            ErrorMessage = errorMessage;
            ErrorPayload = errorPayload;
        }

        public static ServiceResult Ok() => new(ServiceResultStatus.Ok);

        public static ServiceResult ValidationError(string message, object? payload = null) =>
            new(ServiceResultStatus.ValidationError, message, payload);

        public static ServiceResult Unauthorized(string? message = null) =>
            new(ServiceResultStatus.Unauthorized, message);

        public static ServiceResult Forbidden(string message, object? payload = null) =>
            new(ServiceResultStatus.Forbidden, message, payload);

        public static ServiceResult NotFound(string message) =>
            new(ServiceResultStatus.NotFound, message);

        public static ServiceResult Conflict(string message) =>
            new(ServiceResultStatus.Conflict, message);

        public static ServiceResult Error(string message) =>
            new(ServiceResultStatus.Error, message);

        public static ServiceResult ServiceUnavailable(string message) =>
            new(ServiceResultStatus.ServiceUnavailable, message);
    }

    public sealed class ServiceResult<T> : ServiceResult
    {
        public T? Data { get; }

        private ServiceResult(
            ServiceResultStatus status,
            T? data = default,
            string? errorMessage = null,
            object? errorPayload = null)
            : base(status, errorMessage, errorPayload)
        {
            Data = data;
        }

        public static ServiceResult<T> Ok(T data) => new(ServiceResultStatus.Ok, data);

        public static ServiceResult<T> Accepted(T data) => new(ServiceResultStatus.Accepted, data);

        public new static ServiceResult<T> ValidationError(string message, object? payload = null) =>
            new(ServiceResultStatus.ValidationError, default, message, payload);

        public new static ServiceResult<T> Unauthorized(string? message = null) =>
            new(ServiceResultStatus.Unauthorized, default, message);

        public new static ServiceResult<T> Forbidden(string message, object? payload = null) =>
            new(ServiceResultStatus.Forbidden, default, message, payload);

        public new static ServiceResult<T> NotFound(string message) =>
            new(ServiceResultStatus.NotFound, default, message);

        public new static ServiceResult<T> Conflict(string message) =>
            new(ServiceResultStatus.Conflict, default, message);

        public new static ServiceResult<T> Error(string message) =>
            new(ServiceResultStatus.Error, default, message);

        public new static ServiceResult<T> ServiceUnavailable(string message) =>
            new(ServiceResultStatus.ServiceUnavailable, default, message);
    }
}
