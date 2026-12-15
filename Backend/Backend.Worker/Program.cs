using Backend.Data;
using Backend.Repositories;
using Backend.Repositories.IRepositories;
using Backend.Utility;
using Backend.Worker;
using Backend.Worker.Consumers;
using MassTransit;
using Microsoft.EntityFrameworkCore;

AppContext.SetSwitch("Npgsql.EnableLegacyTimestampBehavior", true);

var builder = Host.CreateApplicationBuilder(args);

builder.Services.AddDbContextPool<AppDbContext>(options =>
    options.UseNpgsql(builder.Configuration.GetConnectionString("DefaultConnection")));

builder.Services.Configure<AiSettings>(
    builder.Configuration.GetSection(AiSettings.SectionName));
builder.Services.Configure<EmailSettings>(
    builder.Configuration.GetSection(EmailSettings.SectionName));
builder.Services.Configure<PasswordResetSettings>(
    builder.Configuration.GetSection(PasswordResetSettings.SectionName));

var rabbitMqSection = builder.Configuration.GetSection(RabbitMqSettings.SectionName);
var rabbitMqSettings = rabbitMqSection.Get<RabbitMqSettings>() ?? new RabbitMqSettings();
builder.Services.Configure<RabbitMqSettings>(rabbitMqSection);

builder.Services.AddHttpClient();
builder.Services.AddScoped<EmailService>();
builder.Services.AddScoped<AiStoryGenerator>();
builder.Services.AddScoped<IWordChainRepository, WordChainRepository>();
builder.Services.AddScoped<IWordRepository, WordRepository>();
builder.Services.AddScoped<IPracticeRepository, PracticeRepository>();
builder.Services.AddScoped<IUserProgressRepository, UserProgressRepository>();
builder.Services.AddHostedService<HeartbeatService>();

builder.Services.AddMassTransit(x =>
{
    x.AddConsumer<SendResetEmailConsumer>();
    x.AddConsumer<GenerateStoryConsumer>();
    x.AddConsumer<SaveDailyWordResultConsumer>();
    x.AddConsumer<SavePracticeActivityConsumer>();
    x.AddConsumer<SaveReadingProgressConsumer>();

    x.UsingRabbitMq((context, cfg) =>
    {
        cfg.Host(rabbitMqSettings.Host, rabbitMqSettings.Port, rabbitMqSettings.VirtualHost, h =>
        {
            h.Username(rabbitMqSettings.Username);
            h.Password(rabbitMqSettings.Password);
        });

        int prefetch = Math.Max(1, rabbitMqSettings.PrefetchCount);
        int concurrency = Math.Max(1, rabbitMqSettings.ConcurrentMessageLimit);

        cfg.ReceiveEndpoint("worker-email", e =>
        {
            e.PrefetchCount = prefetch;
            e.ConcurrentMessageLimit = concurrency;
            e.UseMessageRetry(r => r.Intervals(
                TimeSpan.FromSeconds(2),
                TimeSpan.FromSeconds(5),
                TimeSpan.FromSeconds(15)));
            e.ConfigureConsumer<SendResetEmailConsumer>(context);
        });

        cfg.ReceiveEndpoint("worker-story-generation", e =>
        {
            e.PrefetchCount = prefetch;
            e.ConcurrentMessageLimit = concurrency;
            e.UseMessageRetry(r => r.Intervals(
                TimeSpan.FromSeconds(2),
                TimeSpan.FromSeconds(5)));
            e.ConfigureConsumer<GenerateStoryConsumer>(context);
        });

        cfg.ReceiveEndpoint("worker-daily-word-results", e =>
        {
            e.PrefetchCount = prefetch;
            e.ConcurrentMessageLimit = concurrency;
            e.UseMessageRetry(r => r.Intervals(
                TimeSpan.FromSeconds(1),
                TimeSpan.FromSeconds(3),
                TimeSpan.FromSeconds(10)));
            e.ConfigureConsumer<SaveDailyWordResultConsumer>(context);
        });

        cfg.ReceiveEndpoint("worker-practice-activity", e =>
        {
            e.PrefetchCount = prefetch;
            e.ConcurrentMessageLimit = concurrency;
            e.UseMessageRetry(r => r.Intervals(
                TimeSpan.FromSeconds(1),
                TimeSpan.FromSeconds(3),
                TimeSpan.FromSeconds(10)));
            e.ConfigureConsumer<SavePracticeActivityConsumer>(context);
        });

        cfg.ReceiveEndpoint("worker-reading-progress", e =>
        {
            e.PrefetchCount = prefetch;
            e.ConcurrentMessageLimit = concurrency;
            e.UseMessageRetry(r => r.Intervals(
                TimeSpan.FromSeconds(1),
                TimeSpan.FromSeconds(3),
                TimeSpan.FromSeconds(10)));
            e.ConfigureConsumer<SaveReadingProgressConsumer>(context);
        });
    });
});

var host = builder.Build();
await host.RunAsync();
