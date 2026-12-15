namespace Backend.Worker
{
    public class HeartbeatService : BackgroundService
    {
        private static readonly string HeartbeatPath = Path.Combine(
            Environment.GetFolderPath(
                Environment.SpecialFolder.LocalApplicationData,
                Environment.SpecialFolderOption.DoNotVerify),
            "vocardo",
            "worker-heartbeat");

        protected override async Task ExecuteAsync(CancellationToken stoppingToken)
        {
            string? heartbeatDirectory = Path.GetDirectoryName(HeartbeatPath);

            while (!stoppingToken.IsCancellationRequested)
            {
                try
                {
                    if (!string.IsNullOrEmpty(heartbeatDirectory))
                    {
                        Directory.CreateDirectory(heartbeatDirectory);
                    }

                    await File.WriteAllTextAsync(
                        HeartbeatPath,
                        DateTime.UtcNow.ToString("O"),
                        stoppingToken);
                }
                catch (OperationCanceledException)
                {
                    break;
                }
                catch
                {
                    // Ignore transient filesystem errors; healthcheck will fail if heartbeat goes stale.
                }

                await Task.Delay(TimeSpan.FromSeconds(15), stoppingToken);
            }
        }
    }
}
