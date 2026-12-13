package civicpulse_backend.dto.auth;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public class PendingRegistrationRequest {

    @NotBlank(message = "Full name is required")
    @Size(min = 2, max = 100, message = "Full name must be between 2 and 100 characters")
    private String fullName;

    @NotBlank(message = "Email is required")
    @Email(message = "Invalid email address format")
    @Size(max = 150, message = "Email must not exceed 150 characters")
    private String email;

    @Pattern(regexp = "^$|^(?:\\+94|0)?[0-9]{9,10}$", message = "Invalid phone number format")
    @Size(max = 20, message = "Phone number must not exceed 20 characters")
    private String phoneNumber;

    private Long registeredTerritoryId;
    private Long territoryId;

    @DecimalMin(value = "-90.0", message = "Home latitude must be between -90 and 90")
    @DecimalMax(value = "90.0", message = "Home latitude must be between -90 and 90")
    private Double homeLatitude;

    @DecimalMin(value = "-180.0", message = "Home longitude must be between -180 and 180")
    @DecimalMax(value = "180.0", message = "Home longitude must be between -180 and 180")
    private Double homeLongitude;

    public String getFullName() { return fullName; }
    public void setFullName(String fullName) { this.fullName = fullName; }
    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }
    public String getPhoneNumber() { return phoneNumber; }
    public void setPhoneNumber(String phoneNumber) { this.phoneNumber = phoneNumber; }
    public Long getRegisteredTerritoryId() {
        return registeredTerritoryId != null ? registeredTerritoryId : territoryId;
    }
    public void setRegisteredTerritoryId(Long registeredTerritoryId) {
        this.registeredTerritoryId = registeredTerritoryId;
    }
    public Long getTerritoryId() {
        return territoryId != null ? territoryId : registeredTerritoryId;
    }
    public void setTerritoryId(Long territoryId) { this.territoryId = territoryId; }
    public Double getHomeLatitude() { return homeLatitude; }
    public void setHomeLatitude(Double homeLatitude) { this.homeLatitude = homeLatitude; }
    public Double getHomeLongitude() { return homeLongitude; }
    public void setHomeLongitude(Double homeLongitude) { this.homeLongitude = homeLongitude; }
}
