using Backend.Consumers;
using Backend.Data;
using Backend.Hubs;
using Backend.Repositories;
using Backend.Repositories.IRepositories;
using Backend.Services;
using Backend.Services.IServices;
using Backend.Utility;
using MassTransit;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi;
using System.Text;
using System.Threading.RateLimiting;

AppContext.SetSwitch("Npgsql.EnableLegacyTimestampBehavior", true);

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddControllers()
    .AddJsonOptions(options => options.JsonSerializerOptions.MaxDepth = 32);
builder.Services.AddProblemDetails();
builder.Services.AddOpenApi(options =>
{
    options.AddDocumentTransformer((document, context, cancellationToken) =>
    {
        document.Info.Title = "Vocardo API";
        document.Info.Version = "v1";

        document.Components ??= new OpenApiComponents();
        document.Components.SecuritySchemes ??= new Dictionary<string, IOpenApiSecurityScheme>();
        document.Components.SecuritySchemes["Bearer"] = new OpenApiSecurityScheme
        {
            Type = SecuritySchemeType.Http,
            Scheme = "bearer",
            BearerFormat = "JWT",
            Description = "JWT Access Token girin."
        };

        document.Security ??= [];
        document.Security.Add(new OpenApiSecurityRequirement
        {
            [new OpenApiSecuritySchemeReference("Bearer", document)] = []
        });

        return Task.CompletedTask;
    });
});

builder.WebHost.ConfigureKestrel(options =>
    options.Limits.MaxRequestBodySize = 1024 * 1024);

builder.Services.AddDbContextPool<AppDbContext>(options =>
    options.UseNpgsql(builder.Configuration.GetConnectionString("DefaultConnection")));

var jwtSection = builder.Configuration.GetSection(JwtSettings.SectionName);
var jwtSettings = jwtSection.Get<JwtSettings>()
    ?? throw new InvalidOperationException("JWT ayarları eksik.");

if (Encoding.UTF8.GetByteCount(jwtSettings.SecretKey) < 32)
{
    throw new InvalidOperationException("JWT gizli anahtarı en az 32 bayt olmalıdır.");
}

if (string.IsNullOrWhiteSpace(jwtSettings.Issuer) ||
    string.IsNullOrWhiteSpace(jwtSettings.Audience) ||
    jwtSettings.AccessTokenMinutes <= 0 ||
    jwtSettings.RefreshTokenDays <= 0)
{
    throw new InvalidOperationException("JWT süre ayarları geçersiz.");
}

builder.Services.Configure<JwtSettings>(jwtSection);
var googleClientIds = ParseConfigurationList(
    builder.Configuration.GetSection($"{GoogleAuthenticationSettings.SectionName}:ClientIds"));
builder.Services.Configure<GoogleAuthenticationSettings>(options =>
{
    options.ClientIds = googleClientIds;
});
var aiSection = builder.Configuration.GetSection(AiSettings.SectionName);
var aiSettings = aiSection.Get<AiSettings>()
    ?? throw new InvalidOperationException("AI ayarları eksik.");

if (string.IsNullOrWhiteSpace(aiSettings.BaseUrl) ||
    !Uri.TryCreate(aiSettings.BaseUrl, UriKind.Absolute, out _) ||
    string.IsNullOrWhiteSpace(aiSettings.Model) ||
    string.IsNullOrWhiteSpace(aiSettings.StoryPromptTemplate) ||
    aiSettings.TimeoutSeconds <= 0 ||
    aiSettings.MaxOutputTokens <= 0 ||
    aiSettings.StoryWordCount <= 0)
{
    throw new InvalidOperationException("AI genel ayarları eksik veya geçersiz.");
}

builder.Services.Configure<AiSettings>(aiSection);
builder.Services.Configure<EmailSettings>(
    builder.Configuration.GetSection(EmailSettings.SectionName));

var passwordResetSection = builder.Configuration.GetSection(PasswordResetSettings.SectionName);
var passwordResetSettings = passwordResetSection.Get<PasswordResetSettings>()
    ?? throw new InvalidOperationException("Şifre sıfırlama ayarları eksik.");

if (passwordResetSettings.CodeMinValue <= 0 ||
    passwordResetSettings.CodeMaxValue <= passwordResetSettings.CodeMinValue ||
    passwordResetSettings.CodeLifetimeMinutes <= 0)
{
    throw new InvalidOperationException("Şifre sıfırlama ayarları geçersiz.");
}

builder.Services.Configure<PasswordResetSettings>(passwordResetSection);

var allowedOrigins = ParseConfigurationList(
    builder.Configuration.GetSection($"{CorsSettings.SectionName}:AllowedOrigins"));

if (allowedOrigins.Length == 0 || allowedOrigins.Contains("*"))
{
    throw new InvalidOperationException("En az bir geçerli CORS kaynağı tanımlanmalıdır ('*' desteklenmez).");
}

builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
    {
        policy.WithOrigins(allowedOrigins)
              .AllowCredentials()
              .AllowAnyHeader()
              .AllowAnyMethod();
    });
});

builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    options.ForwardLimit = 1;
});

var key = Encoding.UTF8.GetBytes(jwtSettings.SecretKey);
builder.Services.AddAuthentication(options =>
{
    options.DefaultAuthenticateScheme = JwtBearerDefaults.AuthenticationScheme;
    options.DefaultChallengeScheme = JwtBearerDefaults.AuthenticationScheme;
})
.AddJwtBearer(options =>
{
    options.TokenValidationParameters = new TokenValidationParameters
    {
        ValidateIssuer = true,
        ValidateAudience = true,
        ValidateLifetime = true,
        ValidateIssuerSigningKey = true,
        RequireExpirationTime = true,
        ClockSkew = TimeSpan.FromSeconds(30),
        ValidIssuer = jwtSettings.Issuer,
        ValidAudience = jwtSettings.Audience,
        IssuerSigningKey = new SymmetricSecurityKey(key)
    };
    options.Events = new JwtBearerEvents
    {
        OnMessageReceived = context =>
        {
            var accessToken = context.Request.Query["access_token"];
            var path = context.HttpContext.Request.Path;
            if (!string.IsNullOrEmpty(accessToken) &&
                path.StartsWithSegments("/hubs"))
            {
                context.Token = accessToken;
            }
            return Task.CompletedTask;
        }
    };
});

builder.Services.AddSignalR();

var rabbitMqSection = builder.Configuration.GetSection(RabbitMqSettings.SectionName);
var rabbitMqSettings = rabbitMqSection.Get<RabbitMqSettings>() ?? new RabbitMqSettings();
builder.Services.Configure<RabbitMqSettings>(rabbitMqSection);

builder.Services.AddMassTransit(x =>
{
    x.AddConsumer<StoryGenerationCompletedConsumer>();

    x.UsingRabbitMq((context, cfg) =>
    {
        cfg.Host(rabbitMqSettings.Host, rabbitMqSettings.Port, rabbitMqSettings.VirtualHost, h =>
        {
            h.Username(rabbitMqSettings.Username);
            h.Password(rabbitMqSettings.Password);
        });

        cfg.ReceiveEndpoint("api-story-notifications", e =>
        {
            e.ConfigureConsumer<StoryGenerationCompletedConsumer>(context);
        });
    });
});

builder.Services.AddMemoryCache();

builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;

    options.AddPolicy(RateLimitPolicies.SensitiveAuthentication, context =>
        CreateFixedWindowPartition(context, permitLimit: 10, TimeSpan.FromMinutes(30)));
    options.AddPolicy(RateLimitPolicies.Login, context =>
        CreateFixedWindowPartition(context, permitLimit: 20, TimeSpan.FromMinutes(30)));
    options.AddPolicy(RateLimitPolicies.RefreshToken, context =>
        CreateFixedWindowPartition(context, permitLimit: 60, TimeSpan.FromMinutes(5)));
    options.AddPolicy(RateLimitPolicies.AiGeneration, context =>
        CreateFixedWindowPartition(context, permitLimit: 10, TimeSpan.FromMinutes(1)));
});

builder.Services.AddSingleton<JwtHelper>();
builder.Services.AddHttpClient();
builder.Services.AddScoped<EmailService>();
builder.Services.AddScoped<IDashboardRepository, DashboardRepository>();
builder.Services.AddScoped<IPracticeRepository, PracticeRepository>();
builder.Services.AddScoped<IUserRepository, UserRepository>();
builder.Services.AddScoped<IWordRepository, WordRepository>();
builder.Services.AddScoped<IWordChainRepository, WordChainRepository>();
builder.Services.AddScoped<IWordleRepository, WordleRepository>();
builder.Services.AddScoped<IDashboardService, DashboardService>();
builder.Services.AddScoped<IPracticeService, PracticeService>();
builder.Services.AddScoped<IUserService, UserService>();
builder.Services.AddScoped<IWordService, WordService>();
builder.Services.AddScoped<IWordChainService, WordChainService>();
builder.Services.AddScoped<IWordleService, WordleService>();
builder.Services.AddScoped<IUserProgressRepository, UserProgressRepository>();


var app = builder.Build();

// Trust forwarded scheme and client IP from the reverse proxy before HTTPS middleware runs.
app.UseForwardedHeaders();
app.UseExceptionHandler();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    app.UseSwaggerUI(options =>
    {
        options.SwaggerEndpoint("/openapi/v1.json", "Vocardo API v1");
    });
}
else
{
    app.UseHsts();
    app.UseHttpsRedirection();
}

app.UseRouting();
app.UseRateLimiter();
app.UseCors();
app.UseAuthentication();
app.UseAuthorization();
app.MapGet("/health", () => Results.Ok(new { status = "healthy" })).AllowAnonymous();
app.MapControllers();
app.MapHub<NotificationHub>("/hubs/notifications");

if (app.Configuration.GetValue<bool>("Database:ApplyMigrationsOnStartup"))
{
    await using var scope = app.Services.CreateAsyncScope();
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    await db.Database.MigrateAsync();
}

await app.RunAsync();

static RateLimitPartition<string> CreateFixedWindowPartition(
    HttpContext context,
    int permitLimit,
    TimeSpan window)
{
    string clientKey = context.Connection.RemoteIpAddress?.ToString() ?? "unknown-client";

    return RateLimitPartition.GetFixedWindowLimiter(
        clientKey,
        _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = permitLimit,
            Window = window,
            QueueLimit = 0,
            AutoReplenishment = true
        });
}

static string[] ParseConfigurationList(IConfigurationSection section)
{
    IEnumerable<string?> rawValues = !string.IsNullOrWhiteSpace(section.Value)
        ? [section.Value]
        : section.GetChildren().Select(child => child.Value);

    return rawValues
        .Where(value => !string.IsNullOrWhiteSpace(value))
        .SelectMany(value => value!.Split([',', ';'], StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
        .Where(value => !string.IsNullOrWhiteSpace(value))
        .Distinct(StringComparer.Ordinal)
        .ToArray();
}

